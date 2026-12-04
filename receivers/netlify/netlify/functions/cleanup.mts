import type { Config } from "@netlify/functions";
import { createNetlifyDependencies } from "../../src/netlify-dependencies";
import { cleanup } from "../../src/receiver";

// Scheduled daily by Netlify: removes expired check endpoints and records older than 30 days.
export default async function handler(): Promise<Response> {
  const result = await cleanup(createNetlifyDependencies());
  console.log(`Cleanup: ${result.recordsRemoved} record(s) removed; expired endpoints: ${result.endpointsRemoved.join(", ") || "none"}.`);
  return new Response(null, { status: 204 });
}

export const config: Config = {
  schedule: "@daily",
};
