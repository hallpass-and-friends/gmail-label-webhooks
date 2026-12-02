import { createHmac } from "node:crypto";
import vectors from "../../../test-vectors.json";
import { createBlobService } from "../../src/blobs";
import type { IIncomingDelivery, IReceiverDependencies } from "../../src/receiver";
import { createMemoryStores } from "./memory-store";

export const receiverSetup = {
  dependencies,
  signedDelivery,
} as const;

// A controllable clock that moves forward one second per call, so each record gets its own key.
function dependencies(): IReceiverDependencies {
  let tick = Date.parse("2026-12-02T21:00:00Z");
  return {
    blobs: createBlobService(createMemoryStores()),
    getSecret: (endpoint) => (endpoint === "jobs" || endpoint === "slack" ? vectors.secret : null),
    now: () => new Date((tick += 1000)),
  };
}

function signedDelivery(overrides: Partial<IIncomingDelivery> = {}): IIncomingDelivery {
  const rawBody = overrides.rawBody ?? vectors.body;
  return {
    endpoint: "jobs",
    rawBody,
    signatureHeader: `sha256=${createHmac("sha256", vectors.secret).update(rawBody, "utf8").digest("hex")}`,
    deliveryIdHeader: "18c2f4a9b7e1d203:work-order-to-jobs",
    ...overrides,
  };
}
