import { createDelivery, isDue, recordAttempt, retryDelaysMinutes, type IDelivery } from "../src/core";

const start = new Date("2026-12-03T17:00:00Z");
const minute = 60 * 1000;

function newDelivery(): IDelivery {
  return createDelivery("m1:rule", "rule", "m1", start);
}

describe("delivery state", () => {
  it("starts pending and due immediately", () => {
    const delivery = newDelivery();

    expect(delivery).toMatchObject({ status: "pending", attempts: 0 });
    expect(isDue(delivery, start)).toBe(true);
  });

  it("is sent after a 2xx", () => {
    const sent = recordAttempt(newDelivery(), { statusCode: 204, error: null }, start);

    expect(sent).toMatchObject({ status: "sent", attempts: 1, nextAttemptAt: null, lastStatusCode: 204 });
    expect(isDue(sent, start)).toBe(false);
  });

  it("follows the retry schedule, then gives up", () => {
    let delivery = newDelivery();
    let now = start;

    for (const delay of retryDelaysMinutes) {
      delivery = recordAttempt(delivery, { statusCode: 503, error: "Service Unavailable" }, now);
      expect(delivery.status).toBe("pending");
      expect(delivery.nextAttemptAt?.getTime()).toBe(now.getTime() + delay * minute);
      expect(isDue(delivery, now)).toBe(false);
      now = delivery.nextAttemptAt as Date;
      expect(isDue(delivery, now)).toBe(true);
    }

    delivery = recordAttempt(delivery, { statusCode: 503, error: "Service Unavailable" }, now);
    expect(delivery).toMatchObject({ status: "dead", attempts: retryDelaysMinutes.length + 1, nextAttemptAt: null });
  });

  it.each<[string, number | null, "pending" | "dead"]>([
    ["network error", null, "pending"],
    ["500", 500, "pending"],
    ["408 timeout", 408, "pending"],
    ["429 rate limited", 429, "pending"],
    ["401 bad signature", 401, "dead"],
    ["404 unknown endpoint", 404, "dead"],
  ])("after %s the delivery is %s", (_name, statusCode, expected) => {
    expect(recordAttempt(newDelivery(), { statusCode, error: "x" }, start).status).toBe(expected);
  });

  it("clears the last error once sent", () => {
    const failed = recordAttempt(newDelivery(), { statusCode: 500, error: "boom" }, start);
    const sent = recordAttempt(failed, { statusCode: 200, error: null }, new Date(start.getTime() + minute));

    expect(sent).toMatchObject({ status: "sent", attempts: 2, lastError: null });
  });
});
