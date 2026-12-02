import vectors from "../../test-vectors.json";
import { verifySignature } from "../src/receiver";

describe("verifySignature (shared test vectors)", () => {
  it("accepts the expected signature", () => {
    expect(verifySignature(vectors.body, vectors.signature, vectors.secret)).toBe(true);
  });

  it("accepts uppercase hex", () => {
    expect(verifySignature(vectors.body, vectors.signature.toUpperCase().replace("SHA256=", "sha256="), vectors.secret)).toBe(true);
  });

  it.each<[string, string, string | null, string]>([
    ["tampered body", vectors.tamperedBody, vectors.signature, vectors.secret],
    ["wrong secret", vectors.body, vectors.signature, "another-secret"],
    ["missing header", vectors.body, null, vectors.secret],
    ["no sha256= prefix", vectors.body, vectors.signature.replace("sha256=", ""), vectors.secret],
    ["too short", vectors.body, vectors.signature.slice(0, -2), vectors.secret],
    ["not hex", vectors.body, `sha256=${"z".repeat(64)}`, vectors.secret],
  ])("rejects %s", (_name, body, header, secret) => {
    expect(verifySignature(body, header, secret)).toBe(false);
  });
});
