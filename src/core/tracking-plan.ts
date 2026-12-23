import { createDelivery, type IDelivery } from "./delivery-state";
import { matchesRule } from "./matcher";
import type { IMessageSnapshot } from "./message-types";
import type { IRule } from "./rule-types";
import type { ITrackedThread } from "./tracked-thread";
import { createUntrackId } from "./webhook-payload";

// Decisions for Track thread rules; the run supplies Gmail data and writes the results.
export const trackingPlan = {
  start,
  needsCatchUp,
  isAfterMark,
  deliveryId,
  planMessage,
  rowAction,
  untrackDelivery,
  isUnsentRoundDelivery,
} as const;

// What to do with a Tracked row before checking Gmail:
// "check": its rule is an enabled tracking rule, so look at the thread;
// "pause": the rule is disabled (or its row has errors this run), so leave the row as it is;
// "stop": the rule was removed or no longer tracks threads, so drop the row without an untrack.
export type TrackedRowAction = "check" | "pause" | "stop";

export interface ITrackedMessagePlan {
  delivery: IDelivery | null;
  thread: ITrackedThread;
}

// A thread seen with the label for the first time: nothing queued yet, so its whole history goes.
function start(threadId: string, ruleId: string, subject: string, now: Date): ITrackedThread {
  return { threadId, ruleId, subject, trackingSince: now, caughtUpTo: null };
}

// Lets the run skip a quiet thread from its last-message date alone, without reading any messages.
function needsCatchUp(thread: ITrackedThread, lastMessageDate: Date): boolean {
  return thread.caughtUpTo === null || lastMessageDate.getTime() > thread.caughtUpTo.getTime();
}

function isAfterMark(thread: ITrackedThread, messageDate: Date): boolean {
  return thread.caughtUpTo === null || messageDate.getTime() > thread.caughtUpTo.getTime();
}

// Tracking start is part of the ID, so a thread labeled again after untracking gets new deliveries
// (its full history goes again) instead of colliding with the first round's IDs.
function deliveryId(messageId: string, ruleId: string, trackingSince: Date): string {
  return `${messageId}:${ruleId}:${trackingSince.getTime()}`;
}

// Messages arrive oldest first, so Caught up to only ever moves forward, one queued message at a time.
function planMessage(
  message: IMessageSnapshot,
  rule: IRule,
  thread: ITrackedThread,
  knownDeliveryIds: { has(deliveryId: string): boolean },
  now: Date,
): ITrackedMessagePlan {
  if (!isAfterMark(thread, message.date)) {
    return { delivery: null, thread };
  }

  const id = deliveryId(message.id, rule.id, thread.trackingSince);
  const delivery = matchesRule(message, rule, now) && !knownDeliveryIds.has(id) ? createDelivery(id, rule.id, message.id, now) : null;

  return { delivery, thread: { ...thread, caughtUpTo: message.date } };
}

// A rule ID that appears in this run's rule errors might just be mistyped for now, so its rows wait
// instead of being dropped; unreadable rows with no ID make every unknown rule wait.
function rowAction(rule: IRule | undefined, ruleId: string, erroredRuleIds: ReadonlySet<string | null>): TrackedRowAction {
  if (rule === undefined) {
    return erroredRuleIds.has(ruleId) || erroredRuleIds.has(null) ? "pause" : "stop";
  }
  if (!rule.trackThread) {
    return "stop";
  }
  return rule.enabled ? "check" : "pause";
}

// The untrack delivery carries the thread ID where a message delivery carries the message ID.
function untrackDelivery(thread: ITrackedThread, now: Date): IDelivery {
  return createDelivery(createUntrackId(thread.threadId, thread.ruleId, now), thread.ruleId, thread.threadId, now, "untrack");
}

// Messages from this round of tracking that haven't been sent yet; after an untrack they would only
// recreate the conversation the receiver was just told to forget, so the run drops them.
function isUnsentRoundDelivery(delivery: IDelivery, thread: ITrackedThread): boolean {
  return (
    delivery.event === "message" &&
    delivery.status === "pending" &&
    delivery.ruleId === thread.ruleId &&
    delivery.deliveryId === deliveryId(delivery.messageId, thread.ruleId, thread.trackingSince)
  );
}