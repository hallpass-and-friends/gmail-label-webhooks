import { displayName, type IReceivedMessage } from "./received-payload";

export interface ISlackMessage {
  text: string;
}

// What an "alert" endpoint turns a delivery into: a Slack incoming-webhook message in Slack's own format.
// Our payload is generic; this transform is the glue a real integration needs.
export function formatSlackMessage(message: IReceivedMessage): ISlackMessage {
  const lines = [
    `:rotating_light: *Urgent:* <${message.link}|${escape(message.subject)}>`,
    `From: ${escape(displayName(message.from))}`,
  ];
  if (message.snippet) {
    lines.push(`> ${escape(message.snippet)}`);
  }
  return { text: lines.join("\n") };
}

// Slack's mrkdwn treats &, < and > as control characters; everything else is shown as typed.
function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
