import { parseRules, reviveDelivery, type IRetryResult } from "../core";
import { readDeliveries, writeDeliveries } from "./deliveries-sheet";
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

    const updated = deliveries.map((delivery) => {
      if (delivery.status !== "dead") {
        return delivery;
      }
      const rule = rulesById.get(delivery.ruleId);
      if (!rule || !rule.enabled || getSecret(rule.secretName) === null) {
        result.blocked += 1;
        return delivery;
      }
      result.revived += 1;
      return reviveDelivery(delivery, now);
    });

    writeDeliveries(updated);
    return result;
  } finally {
    lock.releaseLock();
  }
}
