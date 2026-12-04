import type { EndpointKind, IEndpointConfig } from "../endpoints";
import type { IDeliveryRecord } from "../receiver";
import { extractAddress } from "./address-extractor";
import { displayName, readMessage, type IReceivedMessage } from "./received-payload";
import { formatSlackMessage } from "./slack-message";

const maxPerColumn = 20;

export interface IJobCard {
  threadId: string;
  customer: string;
  subject: string;
  address: string | null;
  receivedAt: string;
  link: string;
  messages: number;
  // When our latest reply in the thread was sent; null until someone answers the customer.
  repliedAt: string | null;
}

export interface IAlertCard {
  id: string;
  subject: string;
  from: string;
  snippet: string | null;
  receivedAt: string;
  link: string;
  // Exactly what would be posted to Slack (Slack's markup); the page draws a preview from the fields above.
  slackText: string;
}

export interface IBookkeepingCard {
  id: string;
  vendor: string;
  subject: string;
  attachments: string[];
  receivedAt: string;
  link: string;
}

export interface IBoard {
  jobs: IJobCard[];
  alerts: IAlertCard[];
  bookkeeping: IBookkeepingCard[];
}

interface IBoardItem {
  kind: EndpointKind;
  message: IReceivedMessage;
}

// The dispatch board is computed from stored deliveries every time it is read, so it never drifts from them.
// Only signed, first-time deliveries count; each endpoint's kind decides which column a delivery feeds.
export function buildBoard(records: readonly IDeliveryRecord[], endpoints: readonly IEndpointConfig[]): IBoard {
  const kinds = new Map(endpoints.map((config) => [config.name, config.kind]));
  const items: IBoardItem[] = records
    .filter((record) => record.signatureValid && !record.duplicate)
    .map((record) => ({ kind: kinds.get(record.endpoint) ?? "generic", message: readMessage(record.payload) }))
    .filter((item): item is IBoardItem => item.message !== null);

  return {
    jobs: buildJobs(items),
    alerts: newestFirst(items.filter((item) => item.kind === "alert" && item.message.direction === "incoming"))
      .slice(0, maxPerColumn)
      .map(({ message }) => ({
        id: message.id,
        subject: message.subject,
        from: displayName(message.from),
        snippet: message.snippet,
        receivedAt: message.date,
        link: message.link,
        slackText: formatSlackMessage(message).text,
      })),
    bookkeeping: newestFirst(items.filter((item) => item.kind === "bookkeeping" && item.message.direction === "incoming"))
      .slice(0, maxPerColumn)
      .map(({ message }) => ({
        id: message.id,
        vendor: displayName(message.from),
        subject: message.subject,
        attachments: message.attachmentNames,
        receivedAt: message.date,
        link: message.link,
      })),
  };
}

// One card per email thread: the customer's latest message, plus when we last replied (outgoing messages
// in the same thread, from any endpoint, mark the card instead of becoming cards themselves).
function buildJobs(items: readonly IBoardItem[]): IJobCard[] {
  const replies = new Map<string, string>();
  for (const { message } of items) {
    if (message.direction === "outgoing" && message.date > (replies.get(message.threadId) ?? "")) {
      replies.set(message.threadId, message.date);
    }
  }

  const threads = new Map<string, IReceivedMessage[]>();
  for (const { kind, message } of items) {
    if (kind === "job" && message.direction === "incoming") {
      threads.set(message.threadId, [...(threads.get(message.threadId) ?? []), message]);
    }
  }

  return [...threads.values()]
    .map((messages) => {
      const sorted = [...messages].sort((a, b) => b.date.localeCompare(a.date));
      const latest = sorted[0];
      const repliedAt = replies.get(latest.threadId) ?? null;
      return {
        threadId: latest.threadId,
        customer: displayName(latest.from),
        subject: latest.subject,
        address: sorted.map((message) => extractAddress(message.bodyText ?? message.snippet)).find((address) => address !== null) ?? null,
        receivedAt: latest.date,
        link: latest.link,
        messages: messages.length,
        // A reply older than the customer's latest message doesn't answer it.
        repliedAt: repliedAt !== null && repliedAt >= latest.date ? repliedAt : null,
      };
    })
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    .slice(0, maxPerColumn);
}

function newestFirst(items: readonly IBoardItem[]): IBoardItem[] {
  return [...items].sort((a, b) => b.message.date.localeCompare(a.message.date));
}
