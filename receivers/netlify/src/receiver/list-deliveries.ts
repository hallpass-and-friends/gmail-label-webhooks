import { isActive } from "../endpoints";
import type { IDeliveryRecord, IReceiverDependencies } from "./delivery-types";
import { storageKeys } from "./storage-keys";

const defaultLimit = 20;
const maxLimit = 100;

// The public listing: only public, active endpoints, optionally narrowed to one of them.
export async function listPublicDeliveries(
  endpoint: string | null,
  limit: number | null,
  deps: IReceiverDependencies,
): Promise<IDeliveryRecord[]> {
  const now = deps.now();
  const publicNames = (await deps.endpoints.list())
    .filter((config) => config.visibility === "public" && isActive(config, now))
    .map((config) => config.name);
  const names = endpoint === null ? publicNames : publicNames.filter((name) => name === endpoint);
  return listDeliveries(names, limit, deps);
}

// Newest first across the given endpoints, by file name (which starts with the timestamp).
export async function listDeliveries(
  endpoints: readonly string[],
  limit: number | null,
  deps: IReceiverDependencies,
): Promise<IDeliveryRecord[]> {
  const take = Math.min(Math.max(limit ?? defaultLimit, 1), maxLimit);
  const folders = await Promise.all(
    endpoints.map((endpoint) => deps.blobs.listBlobs(storageKeys.container, storageKeys.deliveriesFolder(endpoint))),
  );

  const newest = folders
    .flat()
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
