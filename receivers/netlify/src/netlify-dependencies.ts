import { createBlobService, openNetlifyStore } from "./blobs";
import { formatSlackMessage, readMessage } from "./board";
import { createEndpointRegistry, type IEndpointConfig } from "./endpoints";
import type { IReceiverDependencies } from "./receiver";

// Real dependencies for the deployed functions: Netlify Blobs for deliveries and endpoints, the system clock,
// and, when SLACK_WEBHOOK_URL is set, alerts from public endpoints forwarded to Slack.
export function createNetlifyDependencies(): IReceiverDependencies {
  const blobs = createBlobService(openNetlifyStore);
  return {
    blobs,
    endpoints: createEndpointRegistry(blobs),
    now: () => new Date(),
    onAccepted: forwardAlertToSlack,
  };
}

// Only public alert endpoints are forwarded, so a client's check endpoint never posts into our Slack.
async function forwardAlertToSlack(endpoint: IEndpointConfig, payload: unknown): Promise<void> {
  const slackUrl = process.env.SLACK_WEBHOOK_URL;
  const message = readMessage(payload);
  if (!slackUrl || endpoint.kind !== "alert" || endpoint.visibility !== "public" || message?.direction !== "incoming") {
    return;
  }
  const response = await fetch(slackUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formatSlackMessage(message)),
  });
  if (!response.ok) {
    throw new Error(`Slack answered ${response.status}`);
  }
}
