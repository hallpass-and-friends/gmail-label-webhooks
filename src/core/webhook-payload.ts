import type { IAttachmentInfo, IMessageSnapshot, MessageDirection } from "./message-types";
import type { IRule } from "./rule-types";

const snippetLength = 200;

interface IPayloadBase {
  deliveryId: string;
  ruleId: string;
  attempt: number;
  sentAt: string;
}

export interface IMessagePayload extends IPayloadBase {
  // What happened. Every delivery so far is about one message; tracking adds "untrack" in a later step.
  event: "message";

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

// A tracked thread lost its label (or was deleted). No email content: only which conversation to stop following.
export interface IUntrackPayload extends IPayloadBase {
  event: "untrack";
  thread: {
    id: string;
    link: string;
  };
}

// The receiver switches on `event` to tell the two shapes apart.
export type WebhookPayload = IMessagePayload | IUntrackPayload;

export interface IUntrackTarget {
  deliveryId: string;
  ruleId: string;
  threadId: string;
}

// One delivery per message per rule; the receiver and the Deliveries tab both key on this.
export function createDeliveryId(messageId: string, ruleId: string): string {
  return `${messageId}:${ruleId}`;
}

// Untracking can happen more than once for a thread (labeled again, then unlabeled again), so the time
// keeps each untrack a separate delivery; the receiver's duplicate check keys on this ID.
export function createUntrackId(threadId: string, ruleId: string, now: Date): string {
  return `untrack:${threadId}:${ruleId}:${now.getTime()}`;
}

// Include body decides how much of the email leaves the mailbox: none, a short snippet, or the full text.
// Include body decides how much of the email leaves the mailbox: none, a short snippet, or the full text.
// The run passes the delivery's own ID, because Track thread rules use a different ID format.
export function buildPayload(
  message: IMessageSnapshot,
  rule: IRule,
  attempt: number,
  sentAt: Date,
  deliveryId: string = createDeliveryId(message.id, rule.id),
): IMessagePayload {
  const body = rule.includeBody === "none" ? {} : { snippet: toSnippet(message.plainBody) };
  const fullText = rule.includeBody === "text" ? { bodyText: message.plainBody } : {};

  return {
    event: "message",
    deliveryId,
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

export function buildUntrackPayload(target: IUntrackTarget, attempt: number, sentAt: Date): IUntrackPayload {
  return {
    event: "untrack",
    deliveryId: target.deliveryId,
    ruleId: target.ruleId,
    attempt,
    sentAt: sentAt.toISOString(),
    thread: {
      id: target.threadId,
      link: `https://mail.google.com/mail/#all/${target.threadId}`,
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
