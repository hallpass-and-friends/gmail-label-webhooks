// Imported from the file, not the board index: the board index imports the receiver, which would make a cycle.
import { buildBoard } from "../board/build-board";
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

  const deliveries = await listDeliveries([config.name], viewLimit, deps);
  return {
    status: 200,
    body: {
      endpoint: { name: config.name, label: config.label, kind: config.kind, expiresAt: config.expiresAt },
      deliveries,
      board: buildBoard(deliveries, [config]),
    },
  };
}
