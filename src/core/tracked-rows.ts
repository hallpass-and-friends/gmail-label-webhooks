import { cellValue } from "./cell-value";
import { hyperlinkFormula } from "./sheet-text";
import { trackedColumns, type TrackedColumnKey } from "./tracked-columns";
import type { ITrackedThread } from "./tracked-thread";

// The Tracked tab is written only by the script, so columns are fixed in trackedColumns order.
export const trackedRows = {
  headers,
  toRow,
  fromRow,
  key,
} as const;

const keys = Object.keys(trackedColumns) as TrackedColumnKey[];

function headers(): string[] {
  return keys.map((column) => trackedColumns[column]);
}

// The Conversation cell shows the subject and opens the thread in Gmail.
function toRow(thread: ITrackedThread): unknown[] {
  const url = `https://mail.google.com/mail/#all/${thread.threadId}`;
  return keys.map((column) => {
    if (column === "subject") {
      return hyperlinkFormula(url, thread.subject || "(no subject)");
    }
    return thread[column] ?? "";
  });
}

// Null for a row that isn't a valid tracked thread (hand-edited or blank); the caller decides what to do with it.
// The Conversation cell holds a formula, but reading the tab returns what it shows: the subject.
function fromRow(row: readonly unknown[]): ITrackedThread | null {
  const read = (column: TrackedColumnKey): unknown => row[keys.indexOf(column)];

  const threadId = cellValue.text(read("threadId"));
  const ruleId = cellValue.text(read("ruleId"));
  const trackingSince = cellValue.optionalDate(read("trackingSince"));
  if (!threadId || !ruleId || !trackingSince) {
    return null;
  }

  return {
    threadId,
    ruleId,
    subject: cellValue.text(read("subject")),
    trackingSince,
    newestDelivered: cellValue.optionalDate(read("newestDelivered")),
  };
}

// A thread can be tracked by more than one rule (for example, two receivers), so a row is a thread and a rule.
function key(threadId: string, ruleId: string): string {
  return `${threadId}:${ruleId}`;
}