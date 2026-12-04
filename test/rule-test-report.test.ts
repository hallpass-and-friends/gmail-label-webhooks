import { formatRuleTest, type IRuleTestMessage } from "../src/core";
import { factories } from "./support/factories";

function message(overrides: Partial<IRuleTestMessage> = {}): IRuleTestMessage {
  return {
    subject: "Repair request: leaking water heater",
    from: "Dana Ruiz <dana@example.com>",
    date: new Date("2026-12-04T16:00:00Z"),
    reasons: [],
    deliveryStatus: null,
    ...overrides,
  };
}

describe("formatRuleTest", () => {
  it("lists matches with what would happen, and misses with why", () => {
    const report = formatRuleTest({
      rule: factories.rule(),
      labelFound: true,
      secretSet: true,
      messages: [
        message(),
        message({ subject: "Old one", deliveryStatus: "sent" }),
        message({ subject: "Quote please", reasons: ['body doesn\'t contain "address"'] }),
      ],
    });

    expect(report).toContain('Rule "work-order-to-jobs" (row 2, enabled) → https://jobs.example.com/hooks/email');
    expect(report).toContain("2 of the newest 3 labeled message(s) match.");
    expect(report).toContain('"Repair request: leaking water heater" from Dana Ruiz <dana@example.com> — would be sent on the next run');
    expect(report).toContain('"Old one" from Dana Ruiz <dana@example.com> — already delivered');
    expect(report).toContain('"Quote please" from Dana Ruiz <dana@example.com> — body doesn\'t contain "address"');
  });

  it("stops early when the label doesn't exist", () => {
    const report = formatRuleTest({ rule: factories.rule({ label: "Wrok Order" }), labelFound: false, secretSet: true, messages: [] });

    expect(report).toContain('No Gmail label is named "Wrok Order"');
  });

  it("warns about a missing secret and a disabled rule", () => {
    const report = formatRuleTest({ rule: factories.rule({ enabled: false }), labelFound: true, secretSet: false, messages: [message()] });

    expect(report).toContain("script property JOBS_SECRET is not set");
    expect(report).toContain("the rule is disabled");
  });

  it("says so when nothing is labeled yet", () => {
    expect(formatRuleTest({ rule: factories.rule(), labelFound: true, secretSet: true, messages: [] })).toContain(
      'No incoming messages are labeled "Work Order" yet.',
    );
  });
});
