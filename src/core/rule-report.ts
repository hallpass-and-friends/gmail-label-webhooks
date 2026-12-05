import type { IRuleSet } from "./rule-types";

// The text the office manager sees after "Check rules": a summary line, then each problem by row.
// Script properties each valid rule refers to that aren't set; checked in Apps Script, reported here.
export interface IMissingProperties {
  rowNumber: number;
  ruleId: string;
  names: string[];
}

export function formatRuleReport({ rules, errors }: IRuleSet, missingProperties: readonly IMissingProperties[] = []): string {
  const enabledCount = rules.filter((rule) => rule.enabled).length;
  const lines = [`${rules.length} valid rule(s), ${enabledCount} enabled.`];

  for (const error of errors) {
    const name = error.ruleId ?? "(no ID)";
    lines.push("", `Row ${error.rowNumber} – ${name}:`, ...error.messages.map((message) => `• ${message}`));
  }

  for (const missing of missingProperties) {
    lines.push(
      "",
      `Row ${missing.rowNumber} – ${missing.ruleId}: valid, but deliveries will fail until these Script properties are set:`,
      ...missing.names.map((name) => `• ${name}`),
    );
  }

  return lines.join("\n");
}
