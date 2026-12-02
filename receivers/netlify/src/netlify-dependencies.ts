import { createBlobService, openNetlifyStore } from "./blobs";
import type { IReceiverDependencies } from "./receiver";

// Real dependencies for the deployed functions: Netlify Blobs, env-var secrets, the system clock.
export function createNetlifyDependencies(): IReceiverDependencies {
  return {
    blobs: createBlobService(openNetlifyStore),
    getSecret: (endpoint) => process.env[`WEBHOOK_SECRET_${endpoint.toUpperCase().replace(/-/g, "_")}`] ?? null,
    now: () => new Date(),
  };
}
