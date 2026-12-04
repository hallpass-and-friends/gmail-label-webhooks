import type { IDelivery } from "./delivery-state";
import { asPlainText } from "./sheet-text";

export type LogEvent = "sent" | "retry scheduled" | "failed" | "abandoned" | "requeued";

export interface ILogEntry {
  time: Date;
  event: LogEvent;
  ruleId: string;
  messageId: string;
  // Null when the email couldn't be read (deleted, or not looked up for a requeue); the link then shows the ID.
  subject: string | null;
  attempt: number;
  statusCode: number | null;
  detail: string | null;
}

export const logHeaders = ["Time", "Event", "Rule", "Email", "Attempt", "Status", "Detail"] as const;

const detailLength = 500;

export const logEntries = {
  fromTransition,
  toRow,
} as const;

// Describes what happened to a delivery between two states; null when nothing worth logging changed.
function fromTransition(before: IDelivery, after: IDelivery, subject: string | null, time: Date): ILogEntry | null {
  const event = describeTransition(before, after);
  if (event === null) {
    return null;
  }
  return {
    time,
    event,
    ruleId: after.ruleId,
    messageId: after.messageId,
    subject,
    attempt: after.attempts,
    statusCode: event === "requeued" ? null : after.lastStatusCode,
    detail: event === "sent" || event === "requeued" ? null : after.lastError,
  };
}

function describeTransition(before: IDelivery, after: IDelivery): LogEvent | null {
  const attempted = after.attempts > before.attempts;
  if (before.status === "dead" && after.status === "pending") {
    return "requeued";
  }
  if (after.status === "sent" && attempted) {
    return "sent";
  }
  if (after.status === "pending" && attempted) {
    return "retry scheduled";
  }
  if (after.status === "dead" && before.status !== "dead") {
    return attempted ? "failed" : "abandoned";
  }
  return null;
}

// The Email cell links to the message in Gmail and shows its subject.
function toRow(entry: ILogEntry): unknown[] {
  const url = `https://mail.google.com/mail/#all/${entry.messageId}`;
  const label = entry.subject ?? entry.messageId;
  return [
    entry.time,
    entry.event,
    entry.ruleId,
    `=HYPERLINK("${url}", "${escapeFormulaString(label)}")`,
    entry.attempt,
    entry.statusCode ?? "",
    entry.detail === null ? "" : asPlainText(entry.detail.slice(0, detailLength)),
  ];
}

// Inside a formula string a double quote is written twice.
function escapeFormulaString(value: string): string {
  return value.replace(/"/g, '""');
}
