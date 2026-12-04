import { isActive } from "../endpoints";
import type { IReceiverDependencies } from "./delivery-types";
import { storageKeys } from "./storage-keys";

const recordRetentionDays = 30;
const dayInMs = 24 * 60 * 60 * 1000;

export interface ICleanupResult {
  endpointsRemoved: string[];
  recordsRemoved: number;
}

// Daily: expired check endpoints are removed with all their deliveries; every other endpoint keeps 30 days of records.
export async function cleanup(deps: IReceiverDependencies): Promise<ICleanupResult> {
  const now = deps.now();
  const oldestKept = new Date(now.getTime() - recordRetentionDays * dayInMs).toISOString();
  const result: ICleanupResult = { endpointsRemoved: [], recordsRemoved: 0 };

  for (const config of await deps.endpoints.list()) {
    const expired = !isActive(config, now);
    const records = await deps.blobs.listBlobs(storageKeys.container, storageKeys.deliveriesFolder(config.name));
    // Record names start with the ISO timestamp, so comparing text compares times.
    const toDelete = expired ? records : records.filter((record) => fileName(record.name) < oldestKept);

    for (const record of toDelete) {
      await deps.blobs.deleteBlob(storageKeys.container, record.name);
    }
    result.recordsRemoved += toDelete.length;

    if (expired) {
      await deps.endpoints.remove(config.name);
      result.endpointsRemoved.push(config.name);
    }
  }
  return result;
}

function fileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}
