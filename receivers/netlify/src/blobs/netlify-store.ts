import { getStore } from "@netlify/blobs";
import type { OpenStore } from "./blob-types";

// Strong consistency: a delivery written now must be visible to the next request's duplicate check.
export const openNetlifyStore: OpenStore = (containerName) => getStore({ name: containerName, consistency: "strong" });
