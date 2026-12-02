import { endpointPattern } from "./endpoint-pattern";
import { storageKeys } from "./storage-keys";
import type { IDeliveryRecord, IReceiverDependencies } from "./delivery-types";

const defaultLimit = 20;
const maxLimit = 100;

export async function listDeliveries(
  endpoint: string | null,
  limit: number | null,
  deps: IReceiverDependencies,
): Promise<IDeliveryRecord[]> {
  if (endpoint !== null && !endpointPattern.test(endpoint)) {
    return [];
  }
  const take = Math.min(Math.max(limit ?? defaultLimit, 1), maxLimit);
  const blobs = await deps.blobs.listBlobs(storageKeys.container, storageKeys.deliveriesFolder(endpoint ?? undefined));

  // Newest first by file name (which starts with the timestamp), across endpoint folders too.
  const newest = blobs
    .map((blob) => blob.name)
    .sort((a, b) => compareOrdinal(fileName(b), fileName(a)))
    .slice(0, take);

  const texts = await Promise.all(newest.map((name) => deps.blobs.downloadText(storageKeys.container, name)));
  return texts.filter((text): text is string => text !== null).map((text) => JSON.parse(text) as IDeliveryRecord);
}

// Plain character-code order, the same as StringComparer.Ordinal in the .NET receiver.
function compareOrdinal(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function fileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}
