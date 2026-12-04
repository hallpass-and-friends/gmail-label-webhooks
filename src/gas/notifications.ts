import { buildFailureEmail, type ILogEntry } from "../core";

// Optional script property to send failure emails somewhere other than the account running the script.
const recipientProperty = "NOTIFY_EMAIL";

// A failed notification must never fail the run that recorded the deliveries; it is logged instead.
export function notifyFailures(entries: readonly ILogEntry[]): void {
  const failures = entries.filter((entry) => entry.event === "failed" || entry.event === "abandoned");
  const email = buildFailureEmail(failures, SpreadsheetApp.getActive().getUrl());
  if (email === null) {
    return;
  }
  try {
    const recipient = PropertiesService.getScriptProperties().getProperty(recipientProperty) || Session.getEffectiveUser().getEmail();
    MailApp.sendEmail(recipient, email.subject, email.body);
  } catch (error) {
    console.warn(`Failure email not sent: ${String(error)}`);
  }
}
