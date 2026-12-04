import { accessKeys, isActive } from "../endpoints";
import type { IReceiverDependencies, IReceiverResponse } from "./delivery-types";
import { listDeliveries } from "./list-deliveries";

const viewLimit = 50;

// A client's private view: endpoint name plus its view key. Any mismatch gets the same answer,
// so the response never reveals whether an endpoint name exists.
export async function viewEndpoint(name: string, viewKey: string, deps: IReceiverDependencies): Promise<IReceiverResponse> {
  const config = await deps.endpoints.get(name);
  const allowed =
    config !== null &&
    config.viewKeyHash !== null &&
    isActive(config, deps.now()) &&
    accessKeys.matchesHash(viewKey, config.viewKeyHash);

  if (!config || !allowed) {
    return { status: 401, body: { error: "Unknown endpoint or wrong view key." } };
  }

  return {
    status: 200,
    body: {
      endpoint: { name: config.name, label: config.label, kind: config.kind, expiresAt: config.expiresAt },
      deliveries: await listDeliveries([config.name], viewLimit, deps),
    },
  };
}
