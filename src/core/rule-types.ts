export const bodyInclusions = ["none", "snippet", "text"] as const;

export type BodyInclusion = (typeof bodyInclusions)[number];

//Source of truth for the rules.  Every property (except `rowNumber`) represents a value that will be obtained from the spreadsheet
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


