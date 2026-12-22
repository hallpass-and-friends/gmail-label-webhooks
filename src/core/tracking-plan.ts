import { createDelivery, type IDelivery } from "./delivery-state";
import { matchesRule } from "./matcher";
import type { IMessageSnapshot } from "./message-types";
import type { IRule } from "./rule-types";
import type { ITrackedThread } from "./tracked-thread";

// Decisions for Track thread rules; the run supplies Gmail data and writes the results.
export const trackingPlan = {
  start,
  needsCatchUp,
  isAfterMark,
  deliveryId,
  planMessage,
} as const;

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