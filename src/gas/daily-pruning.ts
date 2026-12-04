import { retention, type IDelivery } from "../core";
import { pruneLog } from "./log-sheet";

const lastPruneProperty = "LAST_PRUNE_DATE";

// Once per calendar day (script time zone): trims the Log and returns the deliveries worth keeping.
// Returns the deliveries unchanged on any other run.
export function pruneIfDue(deliveries: IDelivery[], now: Date): IDelivery[] {
  const properties = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd");
  if (!retention.isPruneDue(properties.getProperty(lastPruneProperty), today)) {
    return deliveries;
  }
  const removed = pruneLog(now);
  const kept = retention.keepDeliveries(deliveries, now);
  properties.setProperty(lastPruneProperty, today);
  console.log(`Daily pruning: ${removed} log row(s), ${deliveries.length - kept.length} delivery row(s) removed.`);
  return kept;
}
