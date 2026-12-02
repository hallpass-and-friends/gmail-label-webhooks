import type { IRuleSet } from "./rule-types";

// The text the office manager sees after "Check rules": a summary line, then each problem by row.
export function formatRuleReport({ rules, errors }: IRuleSet): string {
  const enabledCount = rules.filter((rule) => rule.enabled).length;
  const lines = [`${rules.length} valid rule(s), ${enabledCount} enabled.`];

  for (const error of errors) {
    const name = error.ruleId ?? "(no ID)";
    lines.push("", `Row ${error.rowNumber} – ${name}:`, ...error.messages.map((message) => `• ${message}`));
  }

  return lines.join("\n");
}
