// The parts of the Apps Script payload the board uses, read defensively: records store payloads as unknown.
export interface IReceivedMessage {
  id: string;
  threadId: string;
  link: string;
  direction: "incoming" | "outgoing";
  from: string;
  subject: string;
  date: string;
  snippet: string | null;
  bodyText: string | null;
  attachmentNames: string[];
}

export function readMessage(payload: unknown): IReceivedMessage | null {
  const message = field(payload, "message");
  const id = text(field(message, "id"));
  const threadId = text(field(message, "threadId"));
  if (!id || !threadId) {
    return null;
  }
  const attachments = field(message, "attachments");
  return {
    id,
    threadId,
    link: text(field(message, "link")) || `https://mail.google.com/mail/#all/${id}`,
    // Payloads from before "Include our replies" have no direction; they were all incoming.
    direction: field(message, "direction") === "outgoing" ? "outgoing" : "incoming",
    from: text(field(message, "from")),
    subject: text(field(message, "subject")) || "(no subject)",
    date: text(field(message, "date")),
    snippet: text(field(message, "snippet")) || null,
    bodyText: text(field(message, "bodyText")) || null,
    attachmentNames: Array.isArray(attachments) ? attachments.map((attachment) => text(field(attachment, "name"))).filter(Boolean) : [],
  };
}

// "Dana Ruiz <dana@example.com>" → "Dana Ruiz"; a bare address is returned as is.
export function displayName(from: string): string {
  const name = from.replace(/<[^>]*>/, "").replace(/"/g, "").trim();
  return name || from.replace(/[<>]/g, "").trim();
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
