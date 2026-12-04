import { isActive } from "../endpoints";
import { listPublicDeliveries, type IReceiverDependencies } from "../receiver";
import { buildBoard, type IBoard } from "./build-board";

const recordsForBoard = 100;

export async function buildPublicBoard(deps: IReceiverDependencies): Promise<IBoard & { updatedAt: string }> {
  const now = deps.now();
  const endpoints = (await deps.endpoints.list()).filter((config) => config.visibility === "public" && isActive(config, now));
  const records = await listPublicDeliveries(null, recordsForBoard, deps);
  return { ...buildBoard(records, endpoints), updatedAt: now.toISOString() };
}
