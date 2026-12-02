import { formatRuleReport } from "../src/core";
import { factories } from "./support/factories";

describe("formatRuleReport", () => {
  it("summarizes valid and enabled rules", () => {
    const report = formatRuleReport({
      rules: [factories.rule({ id: "a" }), factories.rule({ id: "b", enabled: false })],
      errors: [],
    });

    expect(report).toBe("2 valid rule(s), 1 enabled.");
  });

  it("lists each problem under its row and rule", () => {
    const report = formatRuleReport({
      rules: [],
      errors: [
        { rowNumber: 3, ruleId: "broken", messages: ["Label is required.", "Webhook URL must be a full https:// address."] },
        { rowNumber: 5, ruleId: null, messages: ["Rule ID must use lowercase letters."] },
      ],
    });

    expect(report.split("\n")).toEqual([
      "0 valid rule(s), 0 enabled.",
      "",
      "Row 3 – broken:",
      "• Label is required.",
      "• Webhook URL must be a full https:// address.",
      "",
      "Row 5 – (no ID):",
      "• Rule ID must use lowercase letters.",
    ]);
  });
});
