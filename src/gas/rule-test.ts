import { createDeliveryId, explainMismatch, formatRuleReport, formatRuleTest, parseRules, propertyReferences, type IRuleTestMessage } from "../core";
import { readDeliveries } from "./deliveries-sheet";
import { getOwnAddresses, listLabelMessages, toSnapshot } from "./gmail-source";
import { readRuleValues } from "./rules-sheet";
import { getSecret } from "./script-secrets";
import { sheetNames } from "./sheet-names";

const messagesToExamine = 10;
const threadsToScan = 10;

// "Test selected rule": a dry run of the rule on the selected Rules row against its label's newest messages.
// Read-only: nothing is sent, recorded or labeled, and a disabled rule can be tested before switching it on.
export function buildSelectedRuleTest(): string {
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== sheetNames.rules) {
    return `Select a rule's row in the ${sheetNames.rules} tab, then choose Test selected rule.`;
  }

  const rowNumber = sheet.getActiveRange()?.getRow() ?? 0;
  const ruleSet = parseRules(readRuleValues() ?? []);
  const rule = ruleSet.rules.find((candidate) => candidate.rowNumber === rowNumber);
  if (!rule) {
    const rowErrors = ruleSet.errors.filter((error) => error.rowNumber === rowNumber);
    return rowErrors.length > 0
      ? `Row ${rowNumber} can't be tested until it is valid.\n\n${formatRuleReport({ rules: [], errors: rowErrors })}`
      : `Row ${rowNumber} has no rule. Select a row with a rule on it.`;
  }

  const now = new Date();
  const { found, messages } = listLabelMessages(rule.label, new Date(0), threadsToScan);
  const ownAddresses = getOwnAddresses();
  const statuses = new Map(readDeliveries().deliveries.map((delivery) => [delivery.deliveryId, delivery.status]));

  // Our own messages are included: the matcher explains why they don't match when Include our replies is off.
  const examined: IRuleTestMessage[] = messages
    .sort((a, b) => b.message.getDate().getTime() - a.message.getDate().getTime())
    .slice(0, messagesToExamine)
    .map(({ message, threadLabels }) => {
      const snapshot = toSnapshot(message, threadLabels, ownAddresses);
      return {
        subject: snapshot.subject,
        from: snapshot.from,
        date: snapshot.date,
        reasons: explainMismatch(snapshot, rule, now),
        deliveryStatus: statuses.get(createDeliveryId(snapshot.id, rule.id)) ?? null,
      };
    });

  const missingProperties = propertyReferences.usedBy(rule).filter((name) => getSecret(name) === null);
  return formatRuleTest({ rule, labelFound: found, missingProperties, messages: examined });
}
