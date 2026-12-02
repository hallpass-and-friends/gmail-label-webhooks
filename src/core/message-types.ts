export interface IAttachmentInfo {
  name: string;
  contentType: string;
  size: number;
}

// A plain-data copy of a Gmail message, so matching never touches Apps Script services.
export interface IMessageSnapshot {
  id: string;
  threadId: string;
  from: string;
  to: string[];
  subject: string;
  date: Date;
  // GmailApp exposes labels per thread, so these are the labels of the message's thread.
  labels: string[];
  plainBody: string;
  attachments: IAttachmentInfo[];
}
