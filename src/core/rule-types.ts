export const bodyInclusions = ["none", "snippet", "text"] as const;

export type BodyInclusion = (typeof bodyInclusions)[number];

export interface IRule {
  id: string;
  enabled: boolean;
  label: string;
  fromContains: string | null;
  subjectPattern: RegExp | null;
  bodyContains: string | null;
  hasAttachment: boolean | null;
  withinHours: number | null;
  webhookUrl: string;
  secretName: string;
  headers: Record<string, string>;
  includeBody: BodyInclusion;
  afterSuccessLabel: string | null;
  markRead: boolean;
  // Off by default: messages this mailbox sent itself are ignored unless a rule opts in.
  includeOurReplies: boolean;
  // Archives the thread after a successful delivery, unless a newer message has arrived in it since.
  archive: boolean;
  // Treats every labeled thread as a whole conversation to follow: history first, then each new message.
  trackThread: boolean;
  rowNumber: number;
}

export interface IRuleError {
  rowNumber: number;
  ruleId: string | null;
  messages: string[];
}

export interface IRuleSet {
  rules: IRule[];
  errors: IRuleError[];
}
