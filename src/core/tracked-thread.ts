// One conversation followed by a Track thread rule.
// Newest delivered is the high-water mark: later runs send only messages after it, so pruning the Deliveries tab
// can never make old messages look new. Null means nothing has been delivered yet, so the whole history goes.
export interface ITrackedThread {
  threadId: string;
  ruleId: string;
  subject: string;
  trackingSince: Date;
  newestDelivered: Date | null;
}