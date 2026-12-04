import { createBlobService, openNetlifyStore } from "./blobs";
import { createEndpointRegistry } from "./endpoints";
import type { IReceiverDependencies } from "./receiver";

// Real dependencies for the deployed functions: Netlify Blobs for deliveries and endpoints, the system clock.
export function createNetlifyDependencies(): IReceiverDependencies {
  const blobs = createBlobService(openNetlifyStore);
  return {
    blobs,
    endpoints: createEndpointRegistry(blobs),
    now: () => new Date(),
  };
}
