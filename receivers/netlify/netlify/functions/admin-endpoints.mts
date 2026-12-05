import type { Config, Context } from "@netlify/functions";
import { manageEndpoints } from "../../src/admin";
import { createNetlifyDependencies } from "../../src/netlify-dependencies";

export default async function handler(request: Request, context: Context): Promise<Response> {
  const result = await manageEndpoints(
    {
      method: request.method,
      name: context.params.name ?? null,
      rotateViewKey: new URL(request.url).pathname.endsWith("/view-key"),
      body: request.method === "POST" ? await request.json().catch(() => null) : null,
      authorization: request.headers.get("authorization"),
    },
    process.env.ADMIN_TOKEN,
    new URL(request.url).origin,
    createNetlifyDependencies(),
  );
  return Response.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}

export const config: Config = {
  path: ["/admin/endpoints", "/admin/endpoints/:name", "/admin/endpoints/:name/view-key"],
  method: ["GET", "POST", "DELETE"],
};
