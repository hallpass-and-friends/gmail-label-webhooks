import { isOwnMessage, type IMessageSnapshot } from "../core";

type GmailMessage = GoogleAppsScript.Gmail.GmailMessage;

export interface ILabelMessages {
  // False when no Gmail label has this name; the run reports it instead of failing.
  found: boolean;
  messages: { message: GmailMessage; threadLabels: string[] }[];
}

// Walks a label's threads newest first and stops at the first thread with nothing newer than `since`.
export function listLabelMessages(labelName: string, since: Date, maxThreads: number): ILabelMessages {
  const label = GmailApp.getUserLabelByName(labelName);
  if (label === null) {
    return { found: false, messages: [] };
  }

  const messages: ILabelMessages["messages"] = [];
  for (const thread of label.getThreads(0, maxThreads)) {
    if (thread.getLastMessageDate().getTime() < since.getTime()) {
      break;
    }
    const threadLabels = thread.getLabels().map((threadLabel) => threadLabel.getName());
    for (const message of thread.getMessages()) {
      if (message.getDate().getTime() >= since.getTime()) {
        messages.push({ message, threadLabels });
      }
    }
  }
  return { found: true, messages };
}

// Used for retries: the message is looked up again so the payload reflects it as it is now.
export function findMessage(messageId: string): { message: GmailMessage; threadLabels: string[] } | null {
  try {
    const message = GmailApp.getMessageById(messageId);
    if (message === null) {
      return null;
    }
    return { message, threadLabels: message.getThread().getLabels().map((label) => label.getName()) };
  } catch {
    // Thrown when the message was deleted or is no longer accessible.
    return null;
  }
}

// The only place that reads Gmail message fields; everything after this works on plain data.
// ownAddresses are this mailbox's address and aliases; a message from one of them is "outgoing".
export function toSnapshot(message: GmailMessage, threadLabels: string[], ownAddresses: readonly string[]): IMessageSnapshot {
  const from = message.getFrom();
  return {
    id: message.getId(),
    threadId: message.getThread().getId(),
    from,
    to: message
      .getTo()
      .split(",")
      .map((address) => address.trim())
      .filter((address) => address !== ""),
    subject: message.getSubject(),
    // Apps Script types its Date separately from the standard one; copying through getTime bridges them.
    date: new Date(message.getDate().getTime()),
    labels: threadLabels,
    plainBody: message.getPlainBody(),
    attachments: message.getAttachments({ includeInlineImages: false }).map((attachment) => ({
      name: attachment.getName(),
      contentType: attachment.getContentType(),
      size: attachment.getSize(),
    })),
    direction: isOwnMessage(from, ownAddresses) ? "outgoing" : "incoming",
  };
}

export function getOwnAddresses(): string[] {
  return [Session.getEffectiveUser().getEmail(), ...GmailApp.getAliases()];
}
