import { createDelivery, type IDelivery } from "./delivery-state";
import { matchRules } from "./matcher";
import type { IMessageSnapshot } from "./message-types";
import type { IRule } from "./rule-types";
import { createDeliveryId } from "./webhook-payload";

// New deliveries for one message: every matching rule that has no delivery for this message yet.
export function planNewDeliveries(
  message: IMessageSnapshot,
  rules: readonly IRule[],
  knownDeliveryIds: ReadonlySet<string>,
  now: Date,
): IDelivery[] {
  return matchRules(message, rules, now)
    .map((rule) => ({ rule, deliveryId: createDeliveryId(message.id, rule.id) }))
    .filter(({ deliveryId }) => !knownDeliveryIds.has(deliveryId))
    .map(({ rule, deliveryId }) => createDelivery(deliveryId, rule.id, message.id, now));
}

export interface IRunSummary {
  skipped: boolean;
  newDeliveries: number;
  ownMessagesSkipped: number;
  sent: number;
  retrying: number;
  dead: number;
  missingLabels: string[];
  invalidDeliveryRows: number[];
  invalidTrackedRows: number[];
  // Tracking labels with more threads than one run looks at; the oldest are not followed.
  cappedLabels: string[];
  untracked: number;
  ruleErrors: number;
  stoppedEarly: boolean;
}

// One line for the toast after "Run now", and for the execution log on scheduled runs.
export function formatRunSummary(summary: IRunSummary): string {
  if (summary.skipped) {
    return "Another run is in progress; skipped.";
  }
  const parts = [
    `${summary.newDeliveries} new`,
    `${summary.sent} sent`,
    `${summary.retrying} retrying`,
    `${summary.dead} failed`,
  ];
  if (summary.untracked > 0) {
    parts.push(`${summary.untracked} untracked`);
  }
  if (summary.ownMessagesSkipped > 0) {
    parts.push(`${summary.ownMessagesSkipped} of your own message(s) skipped`);
  }
  if (summary.missingLabels.length > 0) {
    parts.push(`label not found: ${summary.missingLabels.join(", ")}`);
  }
  if (summary.ruleErrors > 0) {
    parts.push(`${summary.ruleErrors} rule row(s) with errors (Check rules)`);
  }
  if (summary.invalidDeliveryRows.length > 0) {
    parts.push(`unreadable Deliveries rows: ${summary.invalidDeliveryRows.join(", ")}`);
  }
  if (summary.invalidTrackedRows.length > 0) {
    parts.push(`unreadable Tracked rows: ${summary.invalidTrackedRows.join(", ")}`);
  }
  if (summary.cappedLabels.length > 0) {
    parts.push(`too many tracked threads, oldest not followed: ${summary.cappedLabels.join(", ")}`);
  }  
  if (summary.stoppedEarly) {
    parts.push("stopped early to stay within the time limit; the next run continues");
  }
  return `${parts.join(" · ")}.`;
}
