import type { Config } from "@netlify/functions";
import { createNetlifyDependencies } from "../../src/netlify-dependencies";
import { listPublicDeliveries } from "../../src/receiver";

// Public endpoints only; private (client check) endpoints are seen through /view with their key.
export default async function handler(request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const limit = Number(query.get("limit"));
  const records = await listPublicDeliveries(
    query.get("endpoint"),
    Number.isFinite(limit) && limit > 0 ? limit : null,
    createNetlifyDependencies(),
  );
  return Response.json(records);
}

export const config: Config = {
  path: "/deliveries",
  method: "GET",
};
