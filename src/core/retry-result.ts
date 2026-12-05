export interface IRetryResult {
  revived: number;
  // Dead deliveries left alone because retrying would fail the same way (rule disabled or removed, Script property missing).
  blocked: number;
}

export function formatRetryResult({ revived, blocked }: IRetryResult): string {
  const queued = `${revived} failed deliver${revived === 1 ? "y" : "ies"} queued again`;
  return blocked > 0 ? `${queued}; ${blocked} still blocked (rule disabled or removed, or a Script property missing).` : `${queued}.`;
}
