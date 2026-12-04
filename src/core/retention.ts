import type { IDelivery } from "./delivery-state";

const dayInMs = 24 * 60 * 60 * 1000;

export const retentionDays = {
  log: 90,
  deliveries: 30,
} as const;

export const retention = {
  cutoff,
  keepDeliveries,
  countExpiredLogRows,
  isPruneDue,
} as const;

function cutoff(now: Date, days: number): Date {
  return new Date(now.getTime() - days * dayInMs);
}

// Pending deliveries are always kept; finished ones only while recent. The 48-hour duplicate check is well inside 30 days.
function keepDeliveries(deliveries: readonly IDelivery[], now: Date): IDelivery[] {
  const oldest = cutoff(now, retentionDays.deliveries).getTime();
  return deliveries.filter((delivery) => delivery.status === "pending" || delivery.updatedAt.getTime() >= oldest);
}

// The Log is appended in time order, so expired rows are a block at the top: count until the first recent one.
function countExpiredLogRows(times: readonly unknown[], now: Date): number {
  const oldest = cutoff(now, retentionDays.log).getTime();
  const firstRecent = times.findIndex((time) => !(time instanceof Date) || time.getTime() >= oldest);
  return firstRecent === -1 ? times.length : firstRecent;
}

// Once a day: compares calendar dates (in the script's time zone, formatted by the caller as yyyy-MM-dd).
function isPruneDue(lastPruneDate: string | null, today: string): boolean {
  return lastPruneDate !== today;
}
