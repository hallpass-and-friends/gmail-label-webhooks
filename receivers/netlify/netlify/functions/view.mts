import type { Config } from "@netlify/functions";
import { createNetlifyDependencies } from "../../src/netlify-dependencies";
import { viewEndpoint } from "../../src/receiver";

// POST so the view key travels in the body, not the URL (where it would land in history and logs).
export default async function handler(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown; key?: unknown } | null;
  if (typeof body?.endpoint !== "string" || typeof body?.key !== "string") {
    return Response.json({ error: "Send { endpoint, key }." }, { status: 400 });
  }
  const result = await viewEndpoint(body.endpoint, body.key, createNetlifyDependencies());
  return Response.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}

export const config: Config = {
  path: "/view",
  method: "POST",
};
