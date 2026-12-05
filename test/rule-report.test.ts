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

  it("lists valid rules whose Script properties aren't set", () => {
    const report = formatRuleReport(
      { rules: [factories.rule()], errors: [] },
      [{ rowNumber: 2, ruleId: "work-order-to-jobs", names: ["JOBS_SECRET", "CRM_API_KEY"] }],
    );

    expect(report.split("\n")).toEqual([
      "1 valid rule(s), 1 enabled.",
      "",
      "Row 2 – work-order-to-jobs: valid, but deliveries will fail until these Script properties are set:",
      "• JOBS_SECRET",
      "• CRM_API_KEY",
    ]);
  });
});
