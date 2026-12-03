// Apps Script's computeHmacSha256Signature returns Java-style signed bytes (-128..127);
// receivers expect "sha256=" plus lowercase hex, so each byte is masked back to 0..255 first.
export function formatSignature(signatureBytes: readonly number[]): string {
  const hex = signatureBytes.map((byte) => (byte & 0xff).toString(16).padStart(2, "0")).join("");
  return `sha256=${hex}`;
}
