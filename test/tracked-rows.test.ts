import { trackedRows, type ITrackedThread } from "../src/core";

const thread: ITrackedThread = {
  threadId: "18c2f4a9b7e1d203",
  ruleId: "track-board",
  subject: 'Roof bid: "final" numbers',
  trackingSince: new Date("2026-12-01T17:00:00Z"),
  newestDelivered: new Date("2026-12-03T09:30:00Z"),
};

describe("trackedRows", () => {
  it("shows the subject as a link to the thread, with quotes escaped", () => {
    const row = trackedRows.toRow(thread);

    expect(row[2]).toBe('=HYPERLINK("https://mail.google.com/mail/#all/18c2f4a9b7e1d203", "Roof bid: ""final"" numbers")');
  });

  it("reads back a row as the Sheet returns it, with the subject shown instead of the formula", () => {
    const row = trackedRows.toRow(thread);
    row[2] = thread.subject;

    expect(trackedRows.fromRow(row)).toEqual(thread);
  });

  it("reads a thread with nothing delivered yet", () => {
    const row = trackedRows.toRow({ ...thread, newestDelivered: null });
    row[2] = thread.subject;

    expect(trackedRows.fromRow(row)?.newestDelivered).toBeNull();
  });

  it("rejects a row without a thread, rule or start date", () => {
    expect(trackedRows.fromRow(["", "track-board", "x", new Date(), ""])).toBeNull();
    expect(trackedRows.fromRow(["abc", "", "x", new Date(), ""])).toBeNull();
    expect(trackedRows.fromRow(["abc", "track-board", "x", "", ""])).toBeNull();
  });
});