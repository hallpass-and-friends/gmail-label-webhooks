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
});
