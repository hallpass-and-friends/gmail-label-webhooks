import { createDelivery, deliveryColumns, deliveryRows, recordAttempt } from "../src/core";

const now = new Date("2026-12-03T17:00:00Z");

describe("deliveryRows", () => {
  it("has one header per column, in order", () => {
    expect(deliveryRows.headers()).toEqual(Object.values(deliveryColumns));
  });

  it("round-trips a pending delivery with nulls as empty cells", () => {
    const failed = recordAttempt(createDelivery("m1:r", "r", "m1", now), { statusCode: null, error: "DNS error" }, now);
    const row = deliveryRows.toRow({ ...failed, lastStatusCode: null });

    expect(row[deliveryRows.headers().indexOf("Last status")]).toBe("");
    expect(deliveryRows.fromRow(row)).toEqual({ ...failed, lastStatusCode: null });
  });

  it("round-trips a sent delivery", () => {
    const sent = recordAttempt(createDelivery("m1:r", "r", "m1", now), { statusCode: 200, error: null }, now);

    expect(deliveryRows.fromRow(deliveryRows.toRow(sent))).toEqual(sent);
  });

  it("accepts dates that come back from the Sheet as text", () => {
    const row = deliveryRows.toRow(createDelivery("m1:r", "r", "m1", now)).map((cell) => (cell instanceof Date ? cell.toISOString() : cell));

    expect(deliveryRows.fromRow(row)?.createdAt).toEqual(now);
  });

  it.each<[string, (row: unknown[]) => void]>([
    ["a blank row", (row) => row.fill("")],
    ["an unknown status", (row) => (row[3] = "done")],
    ["attempts as text", (row) => (row[4] = "two")],
    ["a missing created date", (row) => (row[8] = "")],
  ])("rejects %s", (_name, corrupt) => {
    const row = deliveryRows.toRow(createDelivery("m1:r", "r", "m1", now));
    corrupt(row);

    expect(deliveryRows.fromRow(row)).toBeNull();
  });

  it("writes an error that starts like a formula as plain text", () => {
    const failed = recordAttempt(createDelivery("m1:r", "r", "m1", now), { statusCode: 500, error: "=1+1" }, now);

    expect(deliveryRows.toRow(failed)[deliveryRows.headers().indexOf("Last error")]).toBe("'=1+1");
  });

  it("reads a row written before the Event column existed as a message delivery", () => {
    const row = deliveryRows.toRow(createDelivery("m1:r", "r", "m1", now)).slice(0, -1);

    expect(deliveryRows.fromRow(row)?.event).toBe("message");
  });

  it("round-trips an untrack delivery and rejects an unknown event", () => {
    const untrack = createDelivery("untrack:t1:r:1", "r", "t1", now, "untrack");
    const row = deliveryRows.toRow(untrack);

    expect(deliveryRows.fromRow(row)).toEqual(untrack);

    row[deliveryRows.headers().indexOf("Event")] = "forward";
    expect(deliveryRows.fromRow(row)).toBeNull();
  });  
});
