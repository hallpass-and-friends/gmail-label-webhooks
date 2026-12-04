import { createDelivery, recordAttempt, retention, type IDelivery } from "../src/core";

const now = new Date("2026-12-04T16:00:00Z");
const day = 24 * 60 * 60 * 1000;

function daysAgo(days: number): Date {
  return new Date(now.getTime() - days * day);
}

function finished(statusCode: number, updatedDaysAgo: number): IDelivery {
  return recordAttempt(createDelivery(`m${updatedDaysAgo}:${statusCode}`, "r", "m", daysAgo(updatedDaysAgo)), { statusCode, error: null }, daysAgo(updatedDaysAgo));
}

describe("retention.keepDeliveries", () => {
  it("keeps recent finished deliveries and every pending one, drops old finished ones", () => {
    const oldPending = createDelivery("old:pending", "r", "m", daysAgo(45));
    const kept = retention.keepDeliveries([finished(200, 31), finished(404, 31), finished(200, 29), oldPending], now);

    expect(kept.map((delivery) => delivery.deliveryId)).toEqual(["m29:200", "old:pending"]);
  });
});

describe("retention.countExpiredLogRows", () => {
  it("counts the old block at the top of the log", () => {
    expect(retention.countExpiredLogRows([daysAgo(120), daysAgo(91), daysAgo(89), daysAgo(1)], now)).toBe(2);
  });

  it("handles an all-expired or all-recent log, and stops at a cell that isn't a date", () => {
    expect(retention.countExpiredLogRows([daysAgo(100), daysAgo(95)], now)).toBe(2);
    expect(retention.countExpiredLogRows([daysAgo(1)], now)).toBe(0);
    expect(retention.countExpiredLogRows([daysAgo(100), "", daysAgo(100)], now)).toBe(1);
  });
});

describe("retention.isPruneDue", () => {
  it("is due once per calendar day", () => {
    expect(retention.isPruneDue(null, "2026-12-04")).toBe(true);
    expect(retention.isPruneDue("2026-12-03", "2026-12-04")).toBe(true);
    expect(retention.isPruneDue("2026-12-04", "2026-12-04")).toBe(false);
  });
});
