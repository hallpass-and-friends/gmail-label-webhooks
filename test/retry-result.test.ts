import { formatRetryResult } from "../src/core";

describe("formatRetryResult", () => {
  it.each<[number, number, string]>([
    [1, 0, "1 failed delivery queued again."],
    [3, 0, "3 failed deliveries queued again."],
    [0, 2, "0 failed deliveries queued again; 2 still blocked (rule disabled or removed, or a Script property missing)."],
  ])("%i revived, %i blocked", (revived, blocked, expected) => {
    expect(formatRetryResult({ revived, blocked })).toBe(expected);
  });
});
