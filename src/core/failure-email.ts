import type { ILogEntry } from "./log-entry";

export interface IFailureEmail {
  subject: string;
  body: string;
}

// One email per run, listing only deliveries that became failed or abandoned in that run.
export function buildFailureEmail(failures: readonly ILogEntry[], spreadsheetUrl: string): IFailureEmail | null {
  if (failures.length === 0) {
    return null;
  }
  const count = failures.length;
  const lines = failures.map((entry) =>
    [
      `• ${entry.subject ?? "(email not available)"}`,
      `  Rule: ${entry.ruleId}`,
      `  ${entry.event === "abandoned" ? "Not sent" : `Failed after ${entry.attempt} attempt(s)`}: ${entry.detail ?? "no detail"}`,
      `  Email: https://mail.google.com/mail/#all/${entry.messageId}`,
    ].join("\n"),
  );

  return {
    subject: `Gmail Label Rules: ${count} deliver${count === 1 ? "y" : "ies"} failed`,
    body: [
      `${count} webhook deliver${count === 1 ? "y" : "ies"} could not be completed:`,
      "",
      ...lines,
      "",
      "What to do: fix the rule (or the receiving system), then open the spreadsheet and choose",
      "Webhook Rules → Retry failed deliveries.",
      "",
      spreadsheetUrl,
    ].join("\n"),
  };
}
