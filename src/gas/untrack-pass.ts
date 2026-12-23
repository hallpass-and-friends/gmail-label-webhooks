import { logEntries, trackingPlan, type IDelivery, type ILogEntry, type IRule, type ITrackedThread } from "../core";
import { threadLabelState } from "./gmail-source";

export interface IUntrackPassInput {
  // Every rule on the Rules tab, enabled or not, so a disabled rule can be told apart from a removed one.
  rules: readonly IRule[];
  erroredRuleIds: ReadonlySet<string | null>;
  deliveries: Map<string, IDelivery>;
  tracked: Map<string, ITrackedThread>;
  seen: ReadonlySet<string>;
  missingLabels: readonly string[];
  deadline: number;
  now: Date;
}

export interface IUntrackPassResult {
  untracked: number;
  log: ILogEntry[];
  // Thread ID → subject, so the Log can name an untrack delivery sent in this run.
  subjects: Map<string, string>;
  stoppedEarly: boolean;
}

// Queues an untrack for each tracked thread that lost its label or was deleted, and drops rows whose rule is gone.
export function runUntrackPass(input: IUntrackPassInput): IUntrackPassResult {
  const result: IUntrackPassResult = { untracked: 0, log: [], subjects: new Map(), stoppedEarly: false };
  const rulesById = new Map(input.rules.map((rule) => [rule.id, rule]));
  const missing = new Set(input.missingLabels.map((label) => label.toLowerCase()));

  for (const [key, row] of [...input.tracked]) {
    const rule = rulesById.get(row.ruleId);
    const action = trackingPlan.rowAction(rule, row.ruleId, input.erroredRuleIds);

    if (action === "stop") {
      input.tracked.delete(key);
      const reason = rule === undefined ? "The rule was removed" : "Track thread was turned off for this rule";
      result.log.push(logEntries.forTrackedThread("tracking stopped", row, `${reason}; no untrack was sent.`, input.now));
      continue;
    }
    // A missing label is reported in the run summary; untracking every thread because of a renamed label
    // would tell the receiver to forget them all.
    if (action === "pause" || rule === undefined || input.seen.has(key) || missing.has(rule.label.toLowerCase())) {
      continue;
    }
    if (Date.now() > input.deadline) {
      result.stoppedEarly = true;
      break;
    }

    // Not in this run's listing, which may be capped, so the thread itself decides.
    const state = threadLabelState(row.threadId, rule.label);
    if (state === "labeled") {
      continue;
    }

    let dropped = 0;
    for (const [deliveryId, delivery] of input.deliveries) {
      if (trackingPlan.isUnsentRoundDelivery(delivery, row)) {
        input.deliveries.delete(deliveryId);
        dropped += 1;
      }
    }
    const untrack = trackingPlan.untrackDelivery(row, input.now);
    input.deliveries.set(untrack.deliveryId, untrack);
    input.tracked.delete(key);
    result.untracked += 1;
    result.subjects.set(row.threadId, row.subject);

    const cause = state === "gone" ? "The thread no longer exists." : `Label "${rule.label}" was removed.`;
    const unsent = dropped > 0 ? ` ${dropped} unsent message(s) dropped.` : "";
    result.log.push(logEntries.forTrackedThread("untracked", row, `${cause}${unsent}`, input.now));
  }
  return result;
}