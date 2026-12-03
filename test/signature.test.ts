import { createHmac } from "node:crypto";
import vectors from "../receivers/test-vectors.json";
import { formatSignature } from "../src/core";

// Apps Script returns signed bytes; this reproduces that from Node's HMAC so the test needs no Apps Script.
function signedBytes(body: string, secret: string): number[] {
  return [...createHmac("sha256", secret).update(body, "utf8").digest()].map((byte) => (byte > 127 ? byte - 256 : byte));
}

describe("formatSignature (shared test vectors)", () => {
  it("produces the exact header both receivers verify", () => {
    expect(formatSignature(signedBytes(vectors.body, vectors.secret))).toBe(vectors.signature);
  });

  it("pads bytes below 16 with a leading zero and maps negative bytes to 0x80–0xff", () => {
    expect(formatSignature([0, 15, -1, -128, 127])).toBe("sha256=000fff807f");
  });
});
