import { parseRules } from "../src/core";
import { factories } from "./support/factories";

describe("parseRules", () => {
  it("parses a minimal valid rule with defaults", () => {
    const { rules, errors } = parseRules(factories.sheet({}));

    expect(errors).toEqual([]);
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({
      id: "work-order-to-jobs",
      enabled: true,
      label: "Work Order",
      fromContains: null,
      hasAttachment: null,
      includeBody: "snippet",
      markRead: false,
      rowNumber: 2,
    });
  });

  it("finds columns by header, regardless of order", () => {
    const [header, row] = factories.sheet({});
    const reversed = [[...header].reverse(), [...row].reverse()];

    expect(parseRules(reversed).rules[0]?.id).toBe("work-order-to-jobs");
  });

  it("reports missing columns instead of guessing", () => {
    const header = factories.headerRow.filter((name) => name !== "Webhook URL");
    const { rules, errors } = parseRules([header]);

    expect(rules).toEqual([]);
    expect(errors[0]?.messages).toEqual(['Missing column "Webhook URL".']);
  });

  it("skips blank rows, including rows of unticked checkboxes", () => {
    const blank = factories.ruleRow({ id: "", label: "", webhookUrl: "", secretName: "", enabled: "" });
    const untickedBoxes = factories.ruleRow({ id: "", label: "", webhookUrl: "", secretName: "", enabled: false, markRead: false });
    const { rules, errors } = parseRules([...factories.sheet({}), blank, untickedBoxes]);

    expect(rules).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  it("still reports a row with a ticked box and nothing else", () => {
    const tickedOnly = factories.ruleRow({ id: "", label: "", webhookUrl: "", secretName: "", enabled: true });

    expect(parseRules([factories.headerRow, tickedOnly]).errors).toHaveLength(1);
  });

  it.each<[unknown, boolean | null]>([
    ["", null],
    ["Any", null],
    ["Yes", true],
    ["No", false],
  ])("Has attachment %p → %p", (cell, expected) => {
    expect(parseRules(factories.sheet({ hasAttachment: cell })).rules[0]?.hasAttachment).toBe(expected);
  });

  it("accepts checkbox booleans and TRUE/FALSE text", () => {
    const { rules } = parseRules(factories.sheet({ hasAttachment: "FALSE", markRead: true }));

    expect(rules[0]?.hasAttachment).toBe(false);
    expect(rules[0]?.markRead).toBe(true);
  });

  it("compiles the subject regex case-insensitively", () => {
    const pattern = parseRules(factories.sheet({ subjectPattern: "^(Re: )?repair" })).rules[0]?.subjectPattern;

    expect(pattern?.test("REPAIR request")).toBe(true);
  });

  it("rejects an invalid regex without affecting other rules", () => {
    const { rules, errors } = parseRules(
      factories.sheet({ id: "broken", subjectPattern: "(unclosed" }, { id: "still-works" }),
    );

    expect(rules.map((rule) => rule.id)).toEqual(["still-works"]);
    expect(errors).toEqual([
      { rowNumber: 2, ruleId: "broken", messages: ['Subject regex "(unclosed" is not a valid regular expression.'] },
    ]);
  });

  it("collects every problem on a row", () => {
    const { errors } = parseRules(
      factories.sheet({ id: "Bad ID", label: "", webhookUrl: "http://insecure.example", secretName: "lower" }),
    );

    expect(errors[0]?.messages).toHaveLength(4);
  });

  it("rejects a duplicate rule ID and keeps the first", () => {
    const { rules, errors } = parseRules(factories.sheet({ label: "First" }, { label: "Second" }));

    expect(rules.map((rule) => rule.label)).toEqual(["First"]);
    expect(errors[0]?.rowNumber).toBe(3);
  });

  it("parses headers JSON and rejects non-string values", () => {
    const valid = parseRules(factories.sheet({ headers: '{"X-Source":"gmail"}' }));
    const invalid = parseRules(factories.sheet({ headers: '{"X-Count":3}' }));

    expect(valid.rules[0]?.headers).toEqual({ "X-Source": "gmail" });
    expect(invalid.errors).toHaveLength(1);
  });

  it("rejects an unknown include-body value and a non-positive window", () => {
    const { errors } = parseRules(factories.sheet({ includeBody: "everything", withinHours: 0 }));

    expect(errors[0]?.messages).toHaveLength(2);
  });

  it("reports an empty Rules tab", () => {
    const { rules, errors } = parseRules([]);

    expect(rules).toEqual([]);
    expect(errors).toEqual([{ rowNumber: 1, ruleId: null, messages: ["The Rules tab is empty."] }]);
  });

  it.each<[string, boolean]>([
    ["https://jobs.example.com/hooks/email", true],
    ["https://hooks.slack.com/services/T000/B000/XXX", true],
    ["http://jobs.example.com/hooks/email", false],
    ["https://", false],
    ["https://localhost/hook", false],
    ["https://jobs.example.com/has space", false],
  ])("webhook URL %s → valid: %s", (url, valid) => {
    expect(parseRules(factories.sheet({ webhookUrl: url })).rules).toHaveLength(valid ? 1 : 0);
  });

  it("reports a rule column that appears more than once, with its column letters", () => {
    const header = [...headerWithNotesUpTo(19), "Label"];
    const { rules, errors } = parseRules([header]);

    expect(rules).toEqual([]);
    expect(errors[0]?.messages).toEqual(['Column "Label" appears more than once (columns C and T).']);
  });

  it("names columns past Z the way the Sheet does", () => {
    const header = [...headerWithNotesUpTo(27), "Label"];

    expect(parseRules([header]).errors[0]?.messages[0]).toContain("columns C and AB");
  });

  it("allows extra columns it doesn't know, such as Notes", () => {
    const [header, row] = factories.sheet({});

    expect(parseRules([[...header, "Notes"], [...row, "call Dana first"]]).rules).toHaveLength(1);
  });

  it.each<[string, string, string]>([
    ["a space in a header name", '{"X Source":"gmail"}', 'Header name "X Source" isn\'t allowed'],
    ["a reserved header", '{"x-signature":"forged"}', 'Header "x-signature" is set by the script itself'],
    ["a line break in a value", '{"X-Note":"a\\r\\nX-Evil: 1"}', 'Header "X-Note" can\'t contain a line break'],
  ])("rejects %s", (_name, headers, message) => {
    const { errors } = parseRules(factories.sheet({ headers }));

    expect(errors[0]?.messages[0]).toContain(message);
  });

  describe("Track thread", () => {
    it("is off by default, and on when ticked with full-text bodies", () => {
      expect(parseRules(factories.sheet({})).rules[0]?.trackThread).toBe(false);
      expect(parseRules(factories.sheet({ trackThread: true, includeBody: "text" })).rules[0]?.trackThread).toBe(true);
    });

    it("needs Include body set to text", () => {
      const { rules, errors } = parseRules(factories.sheet({ trackThread: true, includeBody: "snippet" }));

      expect(rules).toEqual([]);
      expect(errors[0]?.messages).toEqual(['Track thread needs Include body set to "text", so the timeline can show what each message said.']);
    });

    it("refuses conditions that would leave gaps in the conversation", () => {
      const { errors } = parseRules(factories.sheet({ trackThread: true, includeBody: "text", fromContains: "board", withinHours: 24 }));

      expect(errors[0]?.messages).toEqual(["Track thread follows the whole conversation, so From contains, Within hours can't be used on this rule."]);
    });
  });

  it("reads Archive, off by default", () => {
    expect(parseRules(factories.sheet({})).rules[0]?.archive).toBe(false);
    expect(parseRules(factories.sheet({ archive: true })).rules[0]?.archive).toBe(true);
  });

  it("reads Include our replies, off by default", () => {
    expect(parseRules(factories.sheet({})).rules[0]?.includeOurReplies).toBe(false);
    expect(parseRules(factories.sheet({ includeOurReplies: true })).rules[0]?.includeOurReplies).toBe(true);
  });

  it("accepts Script property references in header values and rejects malformed ones", () => {
    expect(parseRules(factories.sheet({ headers: '{"X-Api-Key":"{{CRM_API_KEY}}"}' })).errors).toEqual([]);
    expect(parseRules(factories.sheet({ headers: '{"X-Api-Key":"{{crm key}}"}' })).errors[0]?.messages[0]).toContain(
      'Header "X-Api-Key" refers to {{crm key}}',
    );
  });
});


// Pads the header row with Notes columns to a fixed width, so a duplicate column's letter
// doesn't change every time a rule column is added.
function headerWithNotesUpTo(width: number): string[] {
  return [...factories.headerRow, ...Array.from({ length: width - factories.headerRow.length }, () => "Notes")];
}