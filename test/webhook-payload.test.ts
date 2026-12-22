import { buildPayload, buildUntrackPayload, createDeliveryId, createUntrackId } from "../src/core";
import { factories } from "./support/factories";

const sentAt = new Date("2026-12-03T17:00:00Z");

describe("createDeliveryId", () => {
  it("joins message and rule IDs", () => {
    expect(createDeliveryId("18c2f4a9b7e1d203", "work-order-to-jobs")).toBe(
      "18c2f4a9b7e1d203:work-order-to-jobs",
    );
  });
});

describe("buildPayload", () => {
  it("builds the spec's payload", () => {
    const payload = buildPayload(
      factories.message(),
      factories.rule(),
      2,
      sentAt,
    );

    expect(payload).toMatchObject({
      deliveryId: "18c2f4a9b7e1d203:work-order-to-jobs",
      ruleId: "work-order-to-jobs",
      attempt: 2,
      sentAt: "2026-12-03T17:00:00.000Z",
      message: {
        id: "18c2f4a9b7e1d203",
        link: "https://mail.google.com/mail/#all/18c2f4a9b7e1d203",
        date: "2026-12-01T17:38:51.000Z",
        labels: ["Work Order"],
        attachments: [],
      },
    });
  });

  it.each<["none" | "snippet" | "text", boolean, boolean]>([
    ["none", false, false],
    ["snippet", true, false],
    ["text", true, true],
  ])(
    "include body %s → snippet: %s, bodyText: %s",
    (includeBody, hasSnippet, hasBodyText) => {
      const { message } = buildPayload(
        factories.message(),
        factories.rule({ includeBody }),
        1,
        sentAt,
      );

      expect("snippet" in message).toBe(hasSnippet);
      expect("bodyText" in message).toBe(hasBodyText);
    },
  );

  it("tells the receiver whether the message came in or was sent by this mailbox", () => {
    expect(
      buildPayload(factories.message(), factories.rule(), 1, sentAt).message
        .direction,
    ).toBe("incoming");
    expect(
      buildPayload(
        factories.message({ direction: "outgoing" }),
        factories.rule(),
        1,
        sentAt,
      ).message.direction,
    ).toBe("outgoing");
  });

  it("collapses whitespace in the snippet and cuts long bodies at a word", () => {
    const longBody = `Line one.\n\n  Line two.   ${"word ".repeat(60)}`;
    const { message } = buildPayload(
      factories.message({ plainBody: longBody }),
      factories.rule(),
      1,
      sentAt,
    );

    expect(message.snippet?.startsWith("Line one. Line two. word")).toBe(true);
    expect(message.snippet?.endsWith("word…")).toBe(true);
    expect(message.snippet?.length).toBeLessThanOrEqual(201);
  });

  it("marks every delivery as a message event and includes Cc", () => {
    const payload = buildPayload(
      factories.message({ cc: ["treasurer@example.com"] }),
      factories.rule(),
      1,
      sentAt,
    );

    expect(payload.event).toBe("message");
    expect(payload.message.cc).toEqual(["treasurer@example.com"]);
  });
});

describe("untrack payload", () => {
  it("names the thread and carries no email content", () => {
    const deliveryId = createUntrackId("18c2f4a9b7e1d203", "track-board", sentAt);
    const payload = buildUntrackPayload({ deliveryId, ruleId: "track-board", threadId: "18c2f4a9b7e1d203" }, 1, sentAt);

    expect(payload).toEqual({
      event: "untrack",
      deliveryId: `untrack:18c2f4a9b7e1d203:track-board:${sentAt.getTime()}`,
      ruleId: "track-board",
      attempt: 1,
      sentAt: "2026-12-03T17:00:00.000Z",
      thread: {
        id: "18c2f4a9b7e1d203",
        link: "https://mail.google.com/mail/#all/18c2f4a9b7e1d203",
      },
    });
  });
});
