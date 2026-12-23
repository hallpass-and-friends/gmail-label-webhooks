import {
  abandonDelivery,
  buildPayload,
  buildUntrackPayload,
  buildWebhookRequest,
  isDue,
  isOwnMessage,
  logEntries,
  parseRules,
  trackedRows,
  planNewDeliveries,
  propertyReferences,
  recordAttempt,
  type IDelivery,
  type ILogEntry,
  type IMessageSnapshot,
  type IRule,
  type IRunSummary,
  type IWebhookRequest,
  type WebhookPayload,
} from "../core";
import { pruneIfDue } from "./daily-pruning";
import { readDeliveries, writeDeliveries } from "./deliveries-sheet";
import { findMessage, getOwnAddresses, listLabelMessages, toSnapshot } from "./gmail-source";
import { sendAll, signBody } from "./http-sender";
import { readTracked, writeTracked } from "./tracked-sheet";
import { runTrackingPass } from "./tracking-pass";
import { runUntrackPass } from "./untrack-pass";
import { appendLogEntries } from "./log-sheet";
import { notifyFailures } from "./notifications";
import { readRuleValues } from "./rules-sheet";
import { getSecret } from "./script-secrets";

const searchWindowHours = 48;
const maxThreadsPerLabel = 50;
// Apps Script stops a run at 6 minutes; leave room to write the Deliveries tab.
const timeBudgetMs = 4.5 * 60 * 1000;
const hourInMs = 60 * 60 * 1000;

interface IPreparedSend {
  delivery: IDelivery;
  rule: IRule;
  request: IWebhookRequest;
}

export function runDeliveries(): IRunSummary {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    return emptySummary(true);
  }
  try {
    return runLocked(new Date());
  } finally {
    lock.releaseLock();
  }
}

function runLocked(now: Date): IRunSummary {
  const deadline = now.getTime() + timeBudgetMs;
  const summary = emptySummary(false);

  const { rules, errors } = parseRules(readRuleValues() ?? []);
  summary.ruleErrors = errors.length;
  const enabledRules = rules.filter((rule) => rule.enabled);
  // Track thread rules follow whole conversations in their own pass, so the 48-hour pass leaves them out.
  const messageRules = enabledRules.filter((rule) => !rule.trackThread);
  const trackingRules = enabledRules.filter((rule) => rule.trackThread);

  const load = readDeliveries();
  summary.invalidDeliveryRows = load.invalidRows;
  const deliveries = new Map(load.deliveries.map((delivery) => [delivery.deliveryId, delivery]));
  const snapshots = new Map<string, IMessageSnapshot>();
  const ownAddresses = getOwnAddresses();

  // 1. Find new deliveries for each label that an enabled rule watches.
  for (const [labelKey, labelRules] of groupByLabel(messageRules)) {
    if (Date.now() > deadline) {
      summary.stoppedEarly = true;
      break;
    }
    const since = new Date(now.getTime() - searchWindowHours * hourInMs);
    const { found, messages } = listLabelMessages(labelRules[0].label, since, maxThreadsPerLabel);
    if (!found) {
      summary.missingLabels.push(labelRules[0].label);
      continue;
    }
    for (const { message, threadLabels } of messages) {
      const messageId = message.getId();
      // Reading a message's fields costs Gmail calls, so skip messages every rule has already handled.
      const unhandled = labelRules.filter((rule) => !deliveries.has(`${messageId}:${rule.id}`));
      if (unhandled.length === 0) {
        continue;
      }
      // Our own messages only matter to rules that opted in; otherwise skip them before reading their fields.
      // Skipped every run rather than recorded, so switching a rule's "Include our replies" on later still works.
      if (isOwnMessage(message.getFrom(), ownAddresses) && !unhandled.some((rule) => rule.includeOurReplies)) {
        summary.ownMessagesSkipped += 1;
        continue;
      }
      const snapshot = snapshots.get(messageId) ?? toSnapshot(message, threadLabels, ownAddresses);
      snapshots.set(messageId, snapshot);
      for (const delivery of planNewDeliveries(snapshot, unhandled, new Set(deliveries.keys()), now)) {
        deliveries.set(delivery.deliveryId, delivery);
        summary.newDeliveries += 1;
      }
    }
  }

  // 1b. Catch up tracked threads: queue every message after each thread's Caught up to.
  const trackedLoad = readTracked();
  summary.invalidTrackedRows = trackedLoad.invalidRows;
  const tracked = new Map(trackedLoad.threads.map((thread) => [trackedRows.key(thread.threadId, thread.ruleId), thread]));
  // Skipped when the 48-hour pass already used up the time budget; the next run catches up.
  const pass =
    trackingRules.length > 0 && !summary.stoppedEarly
      ? runTrackingPass({ rules: trackingRules, deliveries, tracked, snapshots, ownAddresses, deadline, now })
      : null;
  if (pass) {
    summary.newDeliveries += pass.newDeliveries;
    summary.missingLabels.push(...pass.missingLabels.filter((label) => !summary.missingLabels.includes(label)));
    summary.cappedLabels = pass.cappedLabels;
    summary.stoppedEarly = pass.stoppedEarly;
  }

  // 1c. Untrack threads that lost their label, and drop rows whose rule is gone.
  const untrack = runUntrackPass({
    rules,
    erroredRuleIds: new Set(errors.map((error) => error.ruleId)),
    deliveries,
    tracked,
    seen: pass?.seen ?? new Set(),
    missingLabels: pass?.missingLabels ?? [],
    deadline,
    now,
  });
  summary.untracked = untrack.untracked;
  summary.stoppedEarly = summary.stoppedEarly || untrack.stoppedEarly;

  // Record new deliveries before sending: a crash mid-send then leaves a pending row to retry,
  // and the receiver's duplicate check covers the rare resend.
  // Deliveries are written before Tracked, so Caught up to never gets ahead of what is actually queued.
  writeDeliveries(sortedByCreation(deliveries));
  writeTracked([...tracked.values()]);

  // 2. Send everything that is due (new deliveries and scheduled retries).
  const rulesById = new Map(rules.map((rule) => [rule.id, rule]));
  const prepared: IPreparedSend[] = [];
  const log: ILogEntry[] = [...untrack.log];
  const logChange = (before: IDelivery, after: IDelivery): void => {
    const subject = snapshots.get(after.messageId)?.subject ?? untrack.subjects.get(after.messageId) ?? null;
    const entry = logEntries.fromTransition(before, after, subject, after.updatedAt);
    if (entry) {
      log.push(entry);
    }
  };
  for (const delivery of deliveries.values()) {
    if (!isDue(delivery, now)) {
      continue;
    }
    if (Date.now() > deadline) {
      summary.stoppedEarly = true;
      break;
    }
    const result = prepareSend(delivery, rulesById, snapshots, ownAddresses, now);
    if (result.kind === "abandoned") {
      deliveries.set(delivery.deliveryId, result.delivery);
      logChange(delivery, result.delivery);
    } else {
      prepared.push(result.send);
    }
  }

  const outcomes = sendAll(prepared.map((send) => send.request));
  prepared.forEach((send, position) => {
    const updated = recordAttempt(send.delivery, outcomes[position], new Date());
    deliveries.set(updated.deliveryId, updated);
    logChange(send.delivery, updated);
    if (updated.status === "sent") {
      applyAfterSuccess(updated, send.rule);
    }
  });

  writeDeliveries(pruneIfDue(sortedByCreation(deliveries), now));
  appendLogEntries(log);
  notifyFailures(log);

  for (const delivery of deliveries.values()) {
    if (delivery.updatedAt.getTime() >= now.getTime()) {
      countStatus(summary, delivery);
    }
  }
  return summary;
}

type PrepareResult = { kind: "ready"; send: IPreparedSend } | { kind: "abandoned"; delivery: IDelivery };

function prepareSend(
  delivery: IDelivery,
  rulesById: ReadonlyMap<string, IRule>,
  snapshots: Map<string, IMessageSnapshot>,
  ownAddresses: readonly string[],
  now: Date,
): PrepareResult {
  const rule = rulesById.get(delivery.ruleId);
  if (!rule || !rule.enabled) {
    return {
      kind: "abandoned",
      delivery: abandonDelivery(delivery, "Rule was removed or disabled.", now),
    };
  }

  const secret = getSecret(rule.secretName);
  if (secret === null) {
    return {
      kind: "abandoned",
      delivery: abandonDelivery(delivery, `Script property ${rule.secretName} is not set.`, now),
    };
  }

  // {{NAME}} references in header values are filled from Script properties only now, at send time.
  const headers = propertyReferences.resolveHeaders(rule.headers, getSecret);
  if (headers.kind === "missing") {
    return {
      kind: "abandoned",
      delivery: abandonDelivery(delivery, `Script property ${headers.names.join(", ")} is not set.`, now),
    };
  }
  if (headers.kind === "invalid") {
    return {
      kind: "abandoned",
      delivery: abandonDelivery(delivery, `Header "${headers.header}" would contain a line break after filling in Script properties.`, now),
    };
  }

  const payload = buildDeliveryPayload(delivery, rule, snapshots, ownAddresses, now);
  if (payload === null) {
    return {
      kind: "abandoned",
      delivery: abandonDelivery(delivery, "The email no longer exists.", now),
    };
  }
  const request = buildWebhookRequest(payload, { ...rule, headers: headers.headers }, (body) => signBody(body, secret));
  return { kind: "ready", send: { delivery, rule, request } };
}

// Null when the email for a message delivery no longer exists.
function buildDeliveryPayload(
  delivery: IDelivery,
  rule: IRule,
  snapshots: Map<string, IMessageSnapshot>,
  ownAddresses: readonly string[],
  now: Date,
): WebhookPayload | null {
  const attempt = delivery.attempts + 1;
  if (delivery.event === "untrack") {
    // No email to read: the untrack names only the thread, which messageId holds for this event.
    return buildUntrackPayload({ deliveryId: delivery.deliveryId, ruleId: rule.id, threadId: delivery.messageId }, attempt, now);
  }
  const snapshot = loadSnapshot(delivery.messageId, snapshots, ownAddresses);
  return snapshot === null ? null : buildPayload(snapshot, rule, attempt, now, delivery.deliveryId);
}

// Reuses the snapshot from this run when there is one; otherwise looks the message up again.
function loadSnapshot(messageId: string, snapshots: Map<string, IMessageSnapshot>, ownAddresses: readonly string[]): IMessageSnapshot | null {
  const cached = snapshots.get(messageId);
  if (cached) {
    return cached;
  }
  const found = findMessage(messageId);
  if (found === null) {
    return null;
  }
  const snapshot = toSnapshot(found.message, found.threadLabels, ownAddresses);
  snapshots.set(messageId, snapshot);
  return snapshot;
}

// A failed label, mark-read or archive is logged, never allowed to undo a delivery that already succeeded.
function applyAfterSuccess(delivery: IDelivery, rule: IRule): void {
  // An untrack delivery's messageId is a thread ID; there is no message to label, mark or archive.
  if (delivery.event !== "message") {
    return;
  }
  if (rule.afterSuccessLabel === null && !rule.markRead && !rule.archive) {
    return;
  }
  try {
    const message = GmailApp.getMessageById(delivery.messageId);
    if (rule.afterSuccessLabel !== null) {
      const label = GmailApp.getUserLabelByName(rule.afterSuccessLabel) ?? GmailApp.createLabel(rule.afterSuccessLabel);
      label.addToThread(message.getThread());
    }
    if (rule.markRead) {
      message.markRead();
    }
    if (rule.archive) {
      archiveIfLatest(message);
    }
  } catch (error) {
    console.warn(`After-success actions failed for ${delivery.deliveryId}: ${String(error)}`);
  }
}

// Gmail archives whole threads, so a thread is left in the inbox when a newer message has arrived
// since this one; otherwise a customer's follow-up would disappear along with the message we handled.
function archiveIfLatest(message: GoogleAppsScript.Gmail.GmailMessage): void {
  const thread = message.getThread();
  const messages = thread.getMessages();
  if (messages[messages.length - 1]?.getId() === message.getId()) {
    thread.moveToArchive();
  }
}

// Rules are grouped by label ignoring case, matching how the matcher compares labels.
function groupByLabel(rules: readonly IRule[]): Map<string, IRule[]> {
  const groups = new Map<string, IRule[]>();
  for (const rule of rules) {
    const key = rule.label.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), rule]);
  }
  return groups;
}

function sortedByCreation(deliveries: ReadonlyMap<string, IDelivery>): IDelivery[] {
  return [...deliveries.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

function countStatus(summary: IRunSummary, delivery: IDelivery): void {
  if (delivery.status === "sent") {
    summary.sent += 1;
  } else if (delivery.status === "dead") {
    summary.dead += 1;
  } else if (delivery.attempts > 0) {
    summary.retrying += 1;
  }
}

function emptySummary(skipped: boolean): IRunSummary {
  return {
    skipped,
    newDeliveries: 0,
    ownMessagesSkipped: 0,
    sent: 0,
    retrying: 0,
    dead: 0,
    missingLabels: [],
    invalidDeliveryRows: [],
    invalidTrackedRows: [],
    cappedLabels: [],
    untracked: 0,
    ruleErrors: 0,
    stoppedEarly: false,
  };
}