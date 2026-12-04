import type { IBlobStore, OpenStore } from "../../src/blobs";

interface IEntry {
  data: string;
  metadata: Record<string, unknown>;
}

// One in-memory store per container name, shared for the life of the factory.
export function createMemoryStores(): OpenStore {
  const containers = new Map<string, Map<string, IEntry>>();

  return (containerName) => {
    const entries = containers.get(containerName) ?? new Map<string, IEntry>();
    containers.set(containerName, entries);
    return createMemoryStore(entries);
  };
}

function createMemoryStore(entries: Map<string, IEntry>): IBlobStore {
  return {
    async get(key) {
      return entries.get(key)?.data ?? null;
    },
    async set(key, data, { metadata }) {
      entries.set(key, { data, metadata });
    },
    async getMetadata(key) {
      const entry = entries.get(key);
      return entry ? { metadata: entry.metadata } : null;
    },
    async delete(key) {
      entries.delete(key);
    },
    async list({ prefix }) {
      const keys = [...entries.keys()].filter((key) => !prefix || key.startsWith(prefix)).sort();
      return { blobs: keys.map((key) => ({ key })) };
    },
  };
}
