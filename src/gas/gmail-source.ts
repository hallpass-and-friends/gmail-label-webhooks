import { isOwnMessage, splitAddressList, type IMessageSnapshot } from "../core";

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

export interface ILabelThreads {
  found: boolean;
  threads: GoogleAppsScript.Gmail.GmailThread[];
  // True when the label has more threads than maxThreads; the oldest were left out.
  capped: boolean;
}

// Every thread with the label, newest first, regardless of date: a label added to an old conversation
// doesn't change its date, so the 48-hour window used for ordinary rules would never see it.
export function listLabelThreads(labelName: string, maxThreads: number): ILabelThreads {
  const label = GmailApp.getUserLabelByName(labelName);
  if (label === null) {
    return { found: false, threads: [], capped: false };
  }
  // Asking for one more than the cap tells a label that overflows from one that holds exactly the cap.
  const threads = label.getThreads(0, maxThreads + 1);
  return { found: true, threads: threads.slice(0, maxThreads), capped: threads.length > maxThreads };
}

export type ThreadLabelState = "labeled" | "unlabeled" | "gone";

// Checks one thread directly; used for Tracked rows the label listing didn't include (it may be capped).
export function threadLabelState(threadId: string, labelName: string): ThreadLabelState {
  try {
    const thread = GmailApp.getThreadById(threadId);
    if (thread === null) {
      return "gone";
    }
    const wanted = labelName.toLowerCase();
    return thread.getLabels().some((label) => label.getName().toLowerCase() === wanted) ? "labeled" : "unlabeled";
  } catch {
    // Thrown when the thread was deleted or is no longer accessible.
    return "gone";
  }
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
    to: splitAddressList(message.getTo()),
    cc: splitAddressList(message.getCc()),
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
