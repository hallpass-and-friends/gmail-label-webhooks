import type { Config, Context } from "@netlify/functions";
import { createNetlifyDependencies } from "../../src/netlify-dependencies";
import { receiveDelivery } from "../../src/receiver";

export default async function handler(request: Request, context: Context): Promise<Response> {
  const result = await receiveDelivery(
    {
      endpoint: context.params.endpoint ?? "",
      rawBody: await request.text(),
      signatureHeader: request.headers.get("x-signature"),
      deliveryIdHeader: request.headers.get("x-delivery-id"),
    },
    createNetlifyDependencies(),
  );
  return Response.json(result.body, { status: result.status });
}

export const config: Config = {
  path: "/hooks/:endpoint",
  method: "POST",
};
