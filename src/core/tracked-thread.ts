// Caught up to is the date of the newest message queued in the Deliveries tab (sent or still retrying there).
// Later runs queue only messages after it, so pruning the Deliveries tab can never make old messages look new.
// Null means nothing has been queued yet, so the whole history goes.
export interface ITrackedThread {
  threadId: string;
  ruleId: string;
  subject: string;
  trackingSince: Date;
  caughtUpTo: Date | null;
}