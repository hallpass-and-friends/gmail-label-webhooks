import { createHmac, timingSafeEqual } from "node:crypto";

const signaturePattern = /^sha256=([0-9a-f]{64})$/i;

// True only when the header is "sha256=<hex>" and matches the HMAC of the exact raw body.
export function verifySignature(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  const match = signaturePattern.exec(signatureHeader ?? "");
  if (!match) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const received = Buffer.from(match[1], "hex");
  // Constant-time compare, so response timing can't reveal how much of a guess was right.
  return timingSafeEqual(expected, received);
}
