import { formatRunSummary, planNewDeliveries, type IRunSummary } from "../src/core";
import { factories } from "./support/factories";

const now = new Date("2026-12-01T18:00:00Z");

describe("planNewDeliveries", () => {
  it("creates a pending delivery for each matching rule", () => {
    const rules = [factories.rule({ id: "to-jobs" }), factories.rule({ id: "to-slack" }), factories.rule({ id: "invoices", label: "Invoice" })];
    const planned = planNewDeliveries(factories.message(), rules, new Set(), now);

    expect(planned.map((delivery) => delivery.deliveryId)).toEqual(["18c2f4a9b7e1d203:to-jobs", "18c2f4a9b7e1d203:to-slack"]);
    expect(planned[0]).toMatchObject({ status: "pending", attempts: 0, messageId: "18c2f4a9b7e1d203", ruleId: "to-jobs" });
  });

  it("skips rules that already have a delivery for this message", () => {
    const rules = [factories.rule({ id: "to-jobs" }), factories.rule({ id: "to-slack" })];
    const planned = planNewDeliveries(factories.message(), rules, new Set(["18c2f4a9b7e1d203:to-jobs"]), now);

    expect(planned.map((delivery) => delivery.ruleId)).toEqual(["to-slack"]);
  });
});

describe("formatRunSummary", () => {
  const base: IRunSummary = {
    skipped: false,
    newDeliveries: 3,
    ownMessagesSkipped: 0,
    sent: 2,
    retrying: 1,
    dead: 0,
    missingLabels: [],
    invalidDeliveryRows: [],
    ruleErrors: 0,
    stoppedEarly: false,
    invalidTrackedRows: [],
    cappedLabels: [],
    untracked: 0,
  };

  it("summarizes counts", () => {
    expect(formatRunSummary(base)).toBe("3 new · 2 sent · 1 retrying · 0 failed.");
  });

  it("adds each problem that occurred", () => {
    const text = formatRunSummary({
      ...base,
      ownMessagesSkipped: 1,
      missingLabels: ["Wrok Order"],
      ruleErrors: 2,
      invalidDeliveryRows: [7],
      stoppedEarly: true,
      invalidTrackedRows: [4],
      cappedLabels: ["Track"],
      untracked: 2,
    });

    expect(text).toContain("1 of your own message(s) skipped");
    expect(text).toContain("label not found: Wrok Order");
    expect(text).toContain("2 rule row(s) with errors (Check rules)");
    expect(text).toContain("unreadable Deliveries rows: 7");
    expect(text).toContain("stopped early");
    expect(text).toContain("unreadable Tracked rows: 4");
    expect(text).toContain("too many tracked threads, oldest not followed: Track");
    expect(text).toContain("2 untracked");    
  });

  it("explains a skipped run", () => {
    expect(formatRunSummary({ ...base, skipped: true })).toBe("Another run is in progress; skipped.");
  });
});
