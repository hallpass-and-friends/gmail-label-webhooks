import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const accessKeys = {
  newSecret,
  newViewKey,
  hash,
  matchesHash,
  matchesToken,
} as const;

// 32 random bytes as hex: the same shape as the secrets created with PowerShell for the demo endpoints.
function newSecret(): string {
  return randomBytes(32).toString("hex");
}

// URL-safe, so it can be pasted into the view page or an email without escaping.
function newViewKey(): string {
  return randomBytes(24).toString("base64url");
}

function hash(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function matchesHash(candidate: string, storedHash: string): boolean {
  return constantTimeEqual(hash(candidate), storedHash);
}

// Compares hashes of both sides, so the comparison is constant time even when the lengths differ.
function matchesToken(candidate: string | null, expected: string | undefined): boolean {
  if (!candidate || !expected) {
    return false;
  }
  return constantTimeEqual(hash(candidate), hash(expected));
}

function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}
