import type { IRule } from "../src/core";
import { explainMismatch, matchRules, matchesRule } from "../src/core";
import { factories } from "./support/factories";

const now = new Date("2026-12-01T18:00:00Z");
const hourInMs = 60 * 60 * 1000;

describe("matchesRule", () => {
  it("matches on label alone, ignoring case", () => {
    expect(matchesRule(factories.message(), factories.rule({ label: "work order" }), now)).toBe(true);
  });

  it("requires the label", () => {
    expect(matchesRule(factories.message({ labels: ["Invoice"] }), factories.rule(), now)).toBe(false);
  });

  describe("each optional condition on its own", () => {
    const message = factories.message({ attachments: [{ name: "photo.jpg", contentType: "image/jpeg", size: 10 }] });

    it.each<[string, Partial<IRule>, boolean]>([
      ["from contains, any case", { fromContains: "EXAMPLE.COM" }, true],
      ["from contains, other sender", { fromContains: "other.com" }, false],
      ["subject pattern matches", { subjectPattern: /water heater/i }, true],
      ["subject pattern misses", { subjectPattern: /^invoice/i }, false],
      ["body contains", { bodyContains: "address" }, true],
      ["body lacks text", { bodyContains: "estimate" }, false],
      ["attachment required, present", { hasAttachment: true }, true],
      ["no attachment required, present", { hasAttachment: false }, false],
      ["within 1 hour", { withinHours: 1 }, true],
      ["within 15 minutes", { withinHours: 0.25 }, false],
    ])("%s → %s", (_name, overrides, expected) => {
      expect(matchesRule(message, factories.rule(overrides), now)).toBe(expected);
    });
  });

  it("requires every condition (AND), not just one", () => {
    const rule = factories.rule({ fromContains: "example.com", subjectPattern: /^invoice/i });

    expect(matchesRule(factories.message(), rule, now)).toBe(false);
  });

  it("counts a message exactly N hours old as within the window", () => {
    const message = factories.message({ date: new Date(now.getTime() - 2 * hourInMs) });

    expect(matchesRule(message, factories.rule({ withinHours: 2 }), now)).toBe(true);
  });
});

describe("matchRules", () => {
  it("returns every enabled rule that matches, in sheet order", () => {
    const rules = [
      factories.rule({ id: "to-jobs" }),
      factories.rule({ id: "to-slack", label: "Urgent" }),
      factories.rule({ id: "disabled", enabled: false }),
      factories.rule({ id: "to-books", label: "Invoice" }),
    ];
    const message = factories.message({ labels: ["Work Order", "Urgent"] });

    expect(matchRules(message, rules, now).map((rule) => rule.id)).toEqual(["to-jobs", "to-slack"]);
  });
});

describe("explainMismatch", () => {
  it("returns nothing for a match", () => {
    expect(explainMismatch(factories.message(), factories.rule(), now)).toEqual([]);
  });

  it("lists every failed condition in plain words", () => {
    const rule = factories.rule({
      label: "Invoice",
      fromContains: "billing@",
      subjectPattern: /^invoice/i,
      bodyContains: "amount due",
      hasAttachment: true,
      withinHours: 0.25,
    });

    expect(explainMismatch(factories.message(), rule, now)).toEqual([
      'not labeled "Invoice"',
      'sender doesn\'t contain "billing@"',
      "subject doesn't match ^invoice",
      'body doesn\'t contain "amount due"',
      "has no attachment",
      "older than 0.25 hour(s)",
    ]);
  });
});

describe("our replies", () => {
  const reply = factories.message({ direction: "outgoing" });

  it("ignores messages sent from this mailbox unless the rule includes our replies", () => {
    expect(explainMismatch(reply, factories.rule(), now)).toEqual(["sent from this mailbox (Include our replies is off)"]);
    expect(matchesRule(reply, factories.rule({ includeOurReplies: true }), now)).toBe(true);
  });

  it("always takes our replies for a Track thread rule", () => {
    expect(matchesRule(reply, factories.rule({ trackThread: true, includeOurReplies: false }), now)).toBe(true);
  });
});