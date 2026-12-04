import type { IBlobService } from "../blobs";
import type { IEndpointConfig } from "./endpoint-types";

const container = "webhook-endpoints";

export interface IEndpointRegistry {
  get(name: string): Promise<IEndpointConfig | null>;
  list(): Promise<IEndpointConfig[]>;
  save(config: IEndpointConfig): Promise<void>;
  remove(name: string): Promise<void>;
}

// Endpoint configs live in their own store, apart from the deliveries, one JSON blob per endpoint.
export function createEndpointRegistry(blobs: IBlobService): IEndpointRegistry {
  return {
    get,
    list,
    save,
    remove,
  };

  async function get(name: string): Promise<IEndpointConfig | null> {
    const text = await blobs.downloadText(container, fileName(name));
    return text === null ? null : (JSON.parse(text) as IEndpointConfig);
  }

  async function list(): Promise<IEndpointConfig[]> {
    const entries = await blobs.listBlobs(container);
    const configs = await Promise.all(entries.map((entry) => get(entry.name.replace(/\.json$/, ""))));
    return configs.filter((config): config is IEndpointConfig => config !== null);
  }

  async function save(config: IEndpointConfig): Promise<void> {
    await blobs.uploadText(container, JSON.stringify(config), "application/json", fileName(config.name));
  }

  async function remove(name: string): Promise<void> {
    await blobs.deleteBlob(container, fileName(name));
  }
}

export function isActive(config: IEndpointConfig, now: Date): boolean {
  return config.expiresAt === null || Date.parse(config.expiresAt) > now.getTime();
}

function fileName(name: string): string {
  return `${name}.json`;
}
