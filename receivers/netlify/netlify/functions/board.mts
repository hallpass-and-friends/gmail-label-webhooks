import type { Config } from "@netlify/functions";
import { buildPublicBoard } from "../../src/board";
import { createNetlifyDependencies } from "../../src/netlify-dependencies";

// The public dispatch board's data: computed from public endpoints' deliveries on every request.
export default async function handler(): Promise<Response> {
  return Response.json(await buildPublicBoard(createNetlifyDependencies()), { headers: { "Cache-Control": "no-store" } });
}

export const config: Config = {
  path: "/board",
  method: "GET",
};
