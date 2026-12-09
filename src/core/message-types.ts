export interface IAttachmentInfo {
  name: string;
  contentType: string;
  size: number;
}

// A plain-data copy of a Gmail message, so matching never touches Apps Script services.
// Outgoing means sent from this mailbox (its own address or a Gmail alias), e.g. the office's reply to a customer.
export type MessageDirection = "incoming" | "outgoing";

export interface IMessageSnapshot {
  id: string;
  threadId: string;
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  date: Date;
  // GmailApp exposes labels per thread, so these are the labels of the message's thread.
  labels: string[];
  plainBody: string;
  attachments: IAttachmentInfo[];
  direction: MessageDirection;
}
