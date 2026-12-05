import { logEntries, parseRules, propertyReferences, reviveDelivery, type ILogEntry, type IRetryResult } from "../core";
import { readDeliveries, writeDeliveries } from "./deliveries-sheet";
import { appendLogEntries } from "./log-sheet";
import { readRuleValues } from "./rules-sheet";
import { getSecret } from "./script-secrets";

// Puts dead deliveries back in the queue, but only those whose rule could now succeed.
// Returns null when a run holds the lock; the caller then asks the user to try again shortly.
export function reviveDeadDeliveries(): IRetryResult | null {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    return null;
  }
  try {
    const now = new Date();
    const rulesById = new Map(parseRules(readRuleValues() ?? []).rules.map((rule) => [rule.id, rule]));
    const { deliveries } = readDeliveries();
    const result: IRetryResult = { revived: 0, blocked: 0 };
    const log: ILogEntry[] = [];

    const updated = deliveries.map((delivery) => {
      if (delivery.status !== "dead") {
        return delivery;
      }
      const rule = rulesById.get(delivery.ruleId);
      // Blocked while anything the rule needs is missing: the secret or a property its headers refer to.
      if (!rule || !rule.enabled || propertyReferences.usedBy(rule).some((name) => getSecret(name) === null)) {
        result.blocked += 1;
        return delivery;
      }
      result.revived += 1;
      const revived = reviveDelivery(delivery, now);
      // The email isn't looked up here, so the Log links it by ID; the delivery's own entries show the subject.
      const entry = logEntries.fromTransition(delivery, revived, null, now);
      if (entry) {
        log.push(entry);
      }
      return revived;
    });

    writeDeliveries(updated);
    appendLogEntries(log);
    return result;
  } finally {
    lock.releaseLock();
  }
}
