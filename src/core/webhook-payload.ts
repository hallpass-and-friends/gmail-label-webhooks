import type { IAttachmentInfo, IMessageSnapshot, MessageDirection } from "./message-types";
import type { IRule } from "./rule-types";

const snippetLength = 200;

export interface IWebhookPayload {
  // What happened. Every delivery so far is about one message; tracking adds "untrack" in a later step.
  event: "message";

  deliveryId: string;
  ruleId: string;
  attempt: number;
  sentAt: string;
  message: {
    id: string;
    threadId: string;
    link: string;
    // Lets the receiving workflow tell "a customer wrote in" from "we replied" without comparing addresses.
    direction: MessageDirection;
    from: string;
    to: string[];
    cc: string[];
    subject: string;
    date: string;
    labels: string[];
    snippet?: string;
    bodyText?: string;
    attachments: IAttachmentInfo[];
  };
}

// One delivery per message per rule; the receiver and the Deliveries tab both key on this.
export function createDeliveryId(messageId: string, ruleId: string): string {
  return `${messageId}:${ruleId}`;
}

// Include body decides how much of the email leaves the mailbox: none, a short snippet, or the full text.
export function buildPayload(message: IMessageSnapshot, rule: IRule, attempt: number, sentAt: Date): IWebhookPayload {
  const body = rule.includeBody === "none" ? {} : { snippet: toSnippet(message.plainBody) };
  const fullText = rule.includeBody === "text" ? { bodyText: message.plainBody } : {};

  return {
    event: "message",
    deliveryId: createDeliveryId(message.id, rule.id),
    ruleId: rule.id,
    attempt,
    sentAt: sentAt.toISOString(),
    message: {
      id: message.id,
      threadId: message.threadId,
      link: `https://mail.google.com/mail/#all/${message.id}`,
      direction: message.direction,
      from: message.from,
      to: message.to,
      cc: message.cc,
      subject: message.subject,
      date: message.date.toISOString(),
      labels: message.labels,
      ...body,
      ...fullText,
      attachments: message.attachments,
    },
  };
}

// GmailApp has no per-message snippet, so build one: whitespace collapsed, cut at a word boundary.
function toSnippet(plainBody: string): string {
  const collapsed = plainBody.replace(/\s+/g, " ").trim();
  if (collapsed.length <= snippetLength) {
    return collapsed;
  }
  const cut = collapsed.slice(0, snippetLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}
