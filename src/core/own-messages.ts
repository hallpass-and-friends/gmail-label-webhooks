// The script reacts to incoming email; messages this mailbox sent itself (its replies in a labeled thread) are skipped.
export function isOwnMessage(from: string, ownAddresses: readonly string[]): boolean {
  const address = extractAddress(from);
  return ownAddresses.some((own) => own.trim().toLowerCase() === address);
}

// "Dana Ruiz <dana@example.com>" → "dana@example.com"; a bare address is returned as is.
function extractAddress(from: string): string {
  const match = /<([^>]+)>/.exec(from);
  return (match ? match[1] : from).trim().toLowerCase();
}
