// The Deliveries tab holds one of these per message per rule; it is the record of what was sent.
export type DeliveryStatus = "pending" | "sent" | "dead";

export interface IDelivery {
  deliveryId: string;
  ruleId: string;
  messageId: string;
  status: DeliveryStatus;
  attempts: number;
  nextAttemptAt: Date | null;
  lastStatusCode: number | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

// What one HTTP attempt produced; statusCode is null when the request never got a response.
export interface IAttemptOutcome {
  statusCode: number | null;
  error: string | null;
}

// Minutes to wait after attempt 1, 2, 3, 4 fails; a failure after the last one marks the delivery dead.
export const retryDelaysMinutes = [1, 5, 15, 60] as const;

const minuteInMs = 60 * 1000;

export function createDelivery(deliveryId: string, ruleId: string, messageId: string, now: Date): IDelivery {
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

// 4xx means the request itself is wrong (bad secret, unknown endpoint), so retrying can't help,
// except 408 (timeout) and 429 (rate limited), which are worth another try like 5xx and network errors.
function classifyOutcome({ statusCode }: IAttemptOutcome): "success" | "retryable" | "permanent" {
  if (statusCode === null) {
    return "retryable";
  }
  if (statusCode >= 200 && statusCode < 300) {
    return "success";
  }
  if (statusCode >= 400 && statusCode < 500 && statusCode !== 408 && statusCode !== 429) {
    return "permanent";
  }
  return "retryable";
}
