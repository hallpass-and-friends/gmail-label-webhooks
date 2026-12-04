import { createHmac } from "node:crypto";
import vectors from "../../../test-vectors.json";
import { createBlobService } from "../../src/blobs";
import { accessKeys, createEndpointRegistry, type IEndpointConfig } from "../../src/endpoints";
import type { IIncomingDelivery, IReceiverDependencies } from "../../src/receiver";
import { createMemoryStores } from "./memory-store";

const start = new Date("2026-12-02T21:00:00Z");

export const receiverSetup = {
  start,
  dependencies,
  endpoint,
  signedDelivery,
  viewKey: "test-view-key",
} as const;

// A controllable clock (one second per call, so each record gets its own key) and two public demo endpoints.
async function dependencies(extra: IEndpointConfig[] = []): Promise<IReceiverDependencies & { advance(ms: number): void }> {
  let tick = start.getTime();
  const blobs = createBlobService(createMemoryStores());
  const endpoints = createEndpointRegistry(blobs);
  for (const config of [endpoint({ name: "jobs", kind: "job" }), endpoint({ name: "slack", kind: "alert" }), ...extra]) {
    await endpoints.save(config);
  }
  return {
    blobs,
    endpoints,
    now: () => new Date((tick += 1000)),
    advance: (ms) => {
      tick += ms;
    },
  };
}

function endpoint(overrides: Partial<IEndpointConfig> = {}): IEndpointConfig {
  return {
    name: "jobs",
    label: "Tidewater jobs",
    kind: "job",
    visibility: "public",
    secret: vectors.secret,
    viewKeyHash: null,
    createdAt: start.toISOString(),
    expiresAt: null,
    ...overrides,
  };
}

// A private client-check endpoint whose view key is receiverSetup.viewKey.
export function privateEndpoint(overrides: Partial<IEndpointConfig> = {}): IEndpointConfig {
  return endpoint({
    name: "acme-check",
    label: "Acme installation check",
    kind: "generic",
    visibility: "private",
    viewKeyHash: accessKeys.hash("test-view-key"),
    expiresAt: new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    ...overrides,
  });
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
