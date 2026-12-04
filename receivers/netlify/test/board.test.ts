import { buildBoard, extractAddress, formatSlackMessage, readMessage } from "../src/board";
import type { IDeliveryRecord } from "../src/receiver";
import { receiverSetup } from "./support/receiver-setup";

const endpoints = [
  receiverSetup.endpoint({ name: "jobs", kind: "job" }),
  receiverSetup.endpoint({ name: "slack", kind: "alert" }),
  receiverSetup.endpoint({ name: "books", kind: "bookkeeping" }),
];

function record(endpoint: string, message: Record<string, unknown>, overrides: Partial<IDeliveryRecord> = {}): IDeliveryRecord {
  return {
    deliveryId: `${String(message.id)}:${endpoint}`,
    endpoint,
    receivedAt: String(message.date),
    signatureValid: true,
    duplicate: false,
    attempt: 1,
    payload: {
      message: {
        threadId: "t1",
        from: "Dana Ruiz <dana@example.com>",
        subject: "Repair request: leaking water heater",
        direction: "incoming",
        attachments: [],
        ...message,
      },
    },
    bodyPreview: null,
    ...overrides,
  };
}

describe("extractAddress", () => {
  it.each<[string, string | null]>([
    ["Hi,\nAddress: 12 Bay St, Unit 4\nThanks", "12 Bay St, Unit 4"],
    ["Service address - 9 Harbor View Drive", "9 Harbor View Drive"],
    ["We're at 1450 Pacific Coast Hwy, please hurry", "1450 Pacific Coast Hwy"],
    ["Our water heater at 22 Ocean Ave. is leaking", "22 Ocean Ave."],
    ["Call me at 555 1234 tomorrow", null],
    ["", null],
  ])("%p → %p", (text, expected) => {
    expect(extractAddress(text)).toBe(expected);
  });
});

describe("buildBoard", () => {
  it("groups a thread into one job card with its message count and address", () => {
    const board = buildBoard(
      [
        record("jobs", { id: "m1", date: "2026-12-04T10:00:00.000Z", bodyText: "Address: 12 Bay St" }),
        record("jobs", { id: "m3", date: "2026-12-04T12:00:00.000Z", subject: "Re: Repair request", snippet: "Any update?" }),
      ],
      endpoints,
    );

    expect(board.jobs).toEqual([
      {
        threadId: "t1",
        customer: "Dana Ruiz",
        subject: "Re: Repair request",
        address: "12 Bay St",
        receivedAt: "2026-12-04T12:00:00.000Z",
        link: "https://mail.google.com/mail/#all/m3",
        messages: 2,
        repliedAt: null,
      },
    ]);
  });

  it("marks a job as replied only when our reply is newer than the customer's latest message", () => {
    const customer = record("jobs", { id: "m1", date: "2026-12-04T10:00:00.000Z" });
    const ourReply = record("jobs", { id: "m2", date: "2026-12-04T10:30:00.000Z", direction: "outgoing", from: "Office <office@tidewater.example>" });
    const followUp = record("jobs", { id: "m3", date: "2026-12-04T11:00:00.000Z" });

    expect(buildBoard([customer, ourReply], endpoints).jobs[0]?.repliedAt).toBe("2026-12-04T10:30:00.000Z");
    expect(buildBoard([customer, ourReply, followUp], endpoints).jobs[0]?.repliedAt).toBeNull();
    expect(buildBoard([ourReply], endpoints).jobs).toEqual([]);
  });

  it("routes each endpoint kind to its column", () => {
    const board = buildBoard(
      [
        record("slack", { id: "a1", threadId: "t2", date: "2026-12-04T09:00:00.000Z", snippet: "Water everywhere" }),
        record("books", { id: "b1", threadId: "t3", date: "2026-12-04T08:00:00.000Z", from: "Coast Supply <ar@coast.example>", attachments: [{ name: "INV-1042.pdf" }] }),
      ],
      endpoints,
    );

    expect(board.jobs).toEqual([]);
    expect(board.alerts.map((alert) => alert.subject)).toEqual(["Repair request: leaking water heater"]);
    expect(board.bookkeeping[0]).toMatchObject({ vendor: "Coast Supply", attachments: ["INV-1042.pdf"] });
  });

  it("ignores rejected and duplicate deliveries, and unknown endpoints", () => {
    const board = buildBoard(
      [
        record("jobs", { id: "m1", date: "2026-12-04T10:00:00.000Z" }, { signatureValid: false }),
        record("jobs", { id: "m2", date: "2026-12-04T10:00:00.000Z" }, { duplicate: true }),
        record("elsewhere", { id: "m3", date: "2026-12-04T10:00:00.000Z" }),
      ],
      endpoints,
    );

    expect(board).toEqual({ jobs: [], alerts: [], bookkeeping: [] });
  });
});

describe("formatSlackMessage", () => {
  it("formats an alert in Slack's own markup, escaping its control characters", () => {
    const message = readMessage({
      message: { id: "a1", threadId: "t", from: "Dana <d@x.com>", subject: "Leak <urgent> & fast", snippet: "Help", date: "2026-12-04T09:00:00Z" },
    });

    expect(message && formatSlackMessage(message).text).toBe(
      ":rotating_light: *Urgent:* <https://mail.google.com/mail/#all/a1|Leak &lt;urgent&gt; &amp; fast>\nFrom: Dana\n> Help",
    );
  });
});
