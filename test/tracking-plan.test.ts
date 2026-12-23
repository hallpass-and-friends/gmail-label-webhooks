import { createDelivery, recordAttempt, trackingPlan } from "../src/core";
import { factories } from "./support/factories";

const now = new Date("2026-12-21T18:00:00Z");
const rule = factories.rule({ id: "track-board", label: "Track", trackThread: true, includeBody: "text" });
const at = (iso: string): Date => new Date(iso);

function message(id: string, date: string, direction: "incoming" | "outgoing" = "incoming") {
  return factories.message({ id, threadId: "t1", date: at(date), labels: ["Track"], direction });
}

describe("trackingPlan", () => {
  const fresh = trackingPlan.start("t1", "track-board", "Roof bid", now);

  it("starts a thread with nothing queued, so every message is after the mark", () => {
    expect(fresh).toEqual({ threadId: "t1", ruleId: "track-board", subject: "Roof bid", trackingSince: now, caughtUpTo: null });
    expect(trackingPlan.needsCatchUp(fresh, at("2026-11-01T00:00:00Z"))).toBe(true);
    expect(trackingPlan.isAfterMark(fresh, at("2026-11-01T00:00:00Z"))).toBe(true);
  });

  it("skips a quiet thread from its last-message date alone", () => {
    const caughtUp = { ...fresh, caughtUpTo: at("2026-12-05T10:00:00Z") };

    expect(trackingPlan.needsCatchUp(caughtUp, at("2026-12-05T10:00:00Z"))).toBe(false);
    expect(trackingPlan.needsCatchUp(caughtUp, at("2026-12-08T09:00:00Z"))).toBe(true);
  });

  it("queues a whole history oldest first, moving Caught up to with each message", () => {
    let thread = fresh;
    const queued: string[] = [];
    const known = new Set<string>();

    for (const item of [
      message("m1", "2026-12-01T09:00:00Z"),
      message("m2", "2026-12-03T09:00:00Z", "outgoing"),
      message("m3", "2026-12-05T09:00:00Z"),
    ]) {
      const plan = trackingPlan.planMessage(item, rule, thread, known, now);
      thread = plan.thread;
      if (plan.delivery) {
        queued.push(plan.delivery.messageId);
        known.add(plan.delivery.deliveryId);
      }
    }

    // The office's own reply (m2) is part of the conversation.
    expect(queued).toEqual(["m1", "m2", "m3"]);
    expect(thread.caughtUpTo).toEqual(at("2026-12-05T09:00:00Z"));
  });

  it("queues nothing at or before Caught up to", () => {
    const caughtUp = { ...fresh, caughtUpTo: at("2026-12-05T09:00:00Z") };
    const plan = trackingPlan.planMessage(message("m3", "2026-12-05T09:00:00Z"), rule, caughtUp, new Set(), now);

    expect(plan).toEqual({ delivery: null, thread: caughtUp });
  });

  it("gives a thread tracked again new delivery IDs, so its history is sent again", () => {
    const first = trackingPlan.planMessage(message("m1", "2026-12-01T09:00:00Z"), rule, fresh, new Set(), now);
    const later = new Date("2027-01-10T18:00:00Z");
    const restarted = trackingPlan.start("t1", "track-board", "Roof bid", later);
    const again = trackingPlan.planMessage(message("m1", "2026-12-01T09:00:00Z"), rule, restarted, new Set([first.delivery?.deliveryId ?? ""]), later);

    expect(first.delivery?.deliveryId).toBe(`m1:track-board:${now.getTime()}`);
    expect(again.delivery?.deliveryId).toBe(`m1:track-board:${later.getTime()}`);
  });

  it("doesn't queue a message twice when its delivery already exists", () => {
    const id = trackingPlan.deliveryId("m1", "track-board", now);
    const plan = trackingPlan.planMessage(message("m1", "2026-12-01T09:00:00Z"), rule, fresh, new Set([id]), now);

    expect(plan.delivery).toBeNull();
    expect(plan.thread.caughtUpTo).toEqual(at("2026-12-01T09:00:00Z"));
  });
});

describe("trackingPlan.rowAction", () => {
  const noErrors = new Set<string | null>();

  it("checks the thread for an enabled tracking rule and pauses a disabled one", () => {
    expect(trackingPlan.rowAction(rule, "track-board", noErrors)).toBe("check");
    expect(trackingPlan.rowAction({ ...rule, enabled: false }, "track-board", noErrors)).toBe("pause");
  });

  it("stops tracking when the rule is removed or no longer tracks threads", () => {
    expect(trackingPlan.rowAction(undefined, "track-board", noErrors)).toBe("stop");
    expect(trackingPlan.rowAction({ ...rule, trackThread: false }, "track-board", noErrors)).toBe("stop");
  });

  it("waits instead of stopping while the rule's row has errors", () => {
    expect(trackingPlan.rowAction(undefined, "track-board", new Set(["track-board"]))).toBe("pause");
    expect(trackingPlan.rowAction(undefined, "track-board", new Set([null]))).toBe("pause");
  });
});

describe("untracking", () => {
  const tracked = { ...trackingPlan.start("t1", "track-board", "Roof bid", now), caughtUpTo: at("2026-12-05T09:00:00Z") };

  it("makes an untrack delivery that names the thread", () => {
    const delivery = trackingPlan.untrackDelivery(tracked, now);

    expect(delivery).toMatchObject({
      deliveryId: `untrack:t1:track-board:${now.getTime()}`,
      ruleId: "track-board",
      messageId: "t1",
      event: "untrack",
      status: "pending",
    });
  });

  it("finds only this round's unsent message deliveries", () => {
    const unsent = createDelivery(trackingPlan.deliveryId("m4", "track-board", now), "track-board", "m4", now);
    const sent = recordAttempt(createDelivery(trackingPlan.deliveryId("m3", "track-board", now), "track-board", "m3", now), {
      statusCode: 200,
      error: null,
    }, now);
    const earlierRound = createDelivery(trackingPlan.deliveryId("m4", "track-board", at("2026-11-01T00:00:00Z")), "track-board", "m4", now);
    const ordinary = createDelivery("m4:track-board", "track-board", "m4", now);

    expect(trackingPlan.isUnsentRoundDelivery(unsent, tracked)).toBe(true);
    expect(trackingPlan.isUnsentRoundDelivery(sent, tracked)).toBe(false);
    expect(trackingPlan.isUnsentRoundDelivery(earlierRound, tracked)).toBe(false);
    expect(trackingPlan.isUnsentRoundDelivery(ordinary, tracked)).toBe(false);
  });
});