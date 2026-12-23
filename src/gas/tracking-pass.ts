import { trackedRows, trackingPlan, type IDelivery, type IMessageSnapshot, type IRule, type ITrackedThread } from "../core";
import { listLabelThreads, toSnapshot } from "./gmail-source";

const maxTrackedThreadsPerLabel = 200;

export interface ITrackingPassInput {
  rules: readonly IRule[];
  deliveries: Map<string, IDelivery>;
  // Keyed by trackedRows.key(threadId, ruleId); updated in place as messages are queued.
  tracked: Map<string, ITrackedThread>;
  snapshots: Map<string, IMessageSnapshot>;
  ownAddresses: readonly string[];
  deadline: number;
  now: Date;
}

export interface ITrackingPassResult {
  newDeliveries: number;
  missingLabels: string[];
  cappedLabels: string[];
  stoppedEarly: boolean;
  // trackedRows keys of every thread this pass listed; the untrack pass checks the rest directly.
  seen: Set<string>;
}

// Queues every message after each tracked thread's Caught up to, for enabled Track thread rules.
// A disabled rule isn't passed in, so its rows stay as they are until it is turned back on.
export function runTrackingPass(input: ITrackingPassInput): ITrackingPassResult {
  const result: ITrackingPassResult = {
    newDeliveries: 0,
    missingLabels: [],
    cappedLabels: [],
    stoppedEarly: false,
    seen: new Set(),
  };

  for (const labelRules of groupByLabel(input.rules)) {
    const label = labelRules[0].label;
    const { found, threads, capped } = listLabelThreads(label, maxTrackedThreadsPerLabel);
    if (!found) {
      result.missingLabels.push(label);
      continue;
    }
    if (capped) {
      result.cappedLabels.push(label);
    }

    for (const thread of threads) {
      if (Date.now() > input.deadline) {
        result.stoppedEarly = true;
        return result;
      }
      for (const rule of labelRules) {
        result.seen.add(trackedRows.key(thread.getId(), rule.id));
      }
      const finished = catchUpThread(thread, labelRules, input, result);
      if (!finished) {
        result.stoppedEarly = true;
        return result;
      }
    }
  }
  return result;
}

// False when the time budget ran out partway; every message queued so far is already reflected in Caught up to.
function catchUpThread(
  thread: GoogleAppsScript.Gmail.GmailThread,
  labelRules: readonly IRule[],
  input: ITrackingPassInput,
  result: ITrackingPassResult,
): boolean {
  const threadId = thread.getId();
  const lastMessageDate = new Date(thread.getLastMessageDate().getTime());

  // This thread's row for each rule that is behind; a rule seeing the thread for the first time starts one.
  const rows = new Map<string, ITrackedThread>();
  for (const rule of labelRules) {
    const row = input.tracked.get(trackedRows.key(threadId, rule.id));
    if (row === undefined) {
      rows.set(rule.id, trackingPlan.start(threadId, rule.id, thread.getFirstMessageSubject(), input.now));
    } else if (trackingPlan.needsCatchUp(row, lastMessageDate)) {
      rows.set(rule.id, row);
    }
  }
  if (rows.size === 0) {
    return true;
  }

  const behind = labelRules.filter((rule) => rows.has(rule.id));
  const threadLabels = thread.getLabels().map((threadLabel) => threadLabel.getName());
  let finished = true;

  for (const message of thread.getMessages()) {
    if (Date.now() > input.deadline) {
      finished = false;
      break;
    }
    const messageDate = new Date(message.getDate().getTime());
    // Reading a message's fields costs Gmail calls, so messages every rule has already queued are skipped by date.
    const pending = behind.filter((rule) => {
      const row = rows.get(rule.id);
      return row !== undefined && trackingPlan.isAfterMark(row, messageDate);
    });
    if (pending.length === 0) {
      continue;
    }

    const snapshot = input.snapshots.get(message.getId()) ?? toSnapshot(message, threadLabels, input.ownAddresses);
    input.snapshots.set(snapshot.id, snapshot);

    for (const rule of pending) {
      const row = rows.get(rule.id);
      if (row === undefined) {
        continue;
      }
      const plan = trackingPlan.planMessage(snapshot, rule, row, input.deliveries, input.now);
      rows.set(rule.id, plan.thread);
      if (plan.delivery) {
        input.deliveries.set(plan.delivery.deliveryId, plan.delivery);
        result.newDeliveries += 1;
      }
    }
  }

  for (const row of rows.values()) {
    input.tracked.set(trackedRows.key(row.threadId, row.ruleId), row);
  }
  return finished;
}

function groupByLabel(rules: readonly IRule[]): IRule[][] {
  const groups = new Map<string, IRule[]>();
  for (const rule of rules) {
    const key = rule.label.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), rule]);
  }
  return [...groups.values()];
}