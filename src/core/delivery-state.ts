// The Deliveries tab holds one of these per message per rule; it is the record of what was sent.
export type DeliveryStatus = "pending" | "sent" | "dead";

// "message" sends one email; "untrack" tells the receiver a tracked thread lost its label.
export type DeliveryEvent = "message" | "untrack";

export interface IDelivery {
  deliveryId: string;
  ruleId: string;
  // For an untrack delivery there is no message, so this holds the thread ID.
  messageId: string;
  status: DeliveryStatus;
  attempts: number;
  nextAttemptAt: Date | null;
  lastStatusCode: number | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
  event: DeliveryEvent;
}

// What one HTTP attempt produced; statusCode is null when the request never got a response.
export interface IAttemptOutcome {
  statusCode: number | null;
  error: string | null;
}

// Minutes to wait after attempt 1, 2, 3, 4 fails; a failure after the last one marks the delivery dead.
// Starts at 5 because the trigger runs every 5 minutes; a shorter delay would not be honored anyway.
export const retryDelaysMinutes = [5, 15, 60, 240] as const;

const minuteInMs = 60 * 1000;

export function createDelivery(deliveryId: string, ruleId: string, messageId: string, now: Date, event: DeliveryEvent = 'message'): IDelivery {
  return {
    deliveryId,
    ruleId,
    messageId,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    lastStatusCode: null,
    lastError: null,
    createdAt: now,
    updatedAt: now,
    event,
  };
}

export function isDue(delivery: IDelivery, now: Date): boolean {
  return delivery.status === "pending" && delivery.nextAttemptAt !== null && delivery.nextAttemptAt.getTime() <= now.getTime();
}

export function recordAttempt(delivery: IDelivery, outcome: IAttemptOutcome, now: Date): IDelivery {
  const attempts = delivery.attempts + 1;
  const base = { ...delivery, attempts, lastStatusCode: outcome.statusCode, lastError: outcome.error, updatedAt: now };
  const kind = classifyOutcome(outcome);

  if (kind === "success") {
    return { ...base, status: "sent", nextAttemptAt: null, lastError: null };
  }

  const delay = retryDelaysMinutes[attempts - 1];
  if (kind === "permanent" || delay === undefined) {
    return { ...base, status: "dead", nextAttemptAt: null };
  }

  return { ...base, status: "pending", nextAttemptAt: new Date(now.getTime() + delay * minuteInMs) };
}

// For deliveries that can't be attempted at all (rule removed or disabled, secret missing, email deleted):
// marked dead with the reason, without counting an attempt.
export function abandonDelivery(delivery: IDelivery, reason: string, now: Date): IDelivery {
  return { ...delivery, status: "dead", nextAttemptAt: null, lastError: reason, updatedAt: now };
}

// "Retry failed deliveries": a dead delivery becomes pending and due now, with a fresh retry schedule.
// The last status and error stay visible until the next attempt replaces them.
export function reviveDelivery(delivery: IDelivery, now: Date): IDelivery {
  if (delivery.status !== "dead") {
    return delivery;
  }
  return { ...delivery, status: "pending", attempts: 0, nextAttemptAt: now, updatedAt: now };
}

// 3xx and 4xx mean the request itself is wrong (a moved URL, bad secret, unknown endpoint), so retrying
// can't help. Redirects aren't followed because the signature header would go wherever the Location says.
// 408 (timeout) and 429 (rate limited) are worth another try, like 5xx and network errors.
function classifyOutcome({ statusCode }: IAttemptOutcome): "success" | "retryable" | "permanent" {
  if (statusCode === null) {
    return "retryable";
  }
  if (statusCode >= 200 && statusCode < 300) {
    return "success";
  }
  if (statusCode >= 300 && statusCode < 500 && statusCode !== 408 && statusCode !== 429) {
    return "permanent";
  }
  return "retryable";
}
