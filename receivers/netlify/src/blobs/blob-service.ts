import type { IBlobDto, IBlobService, OpenStore } from "./blob-types";

// Netlify Blobs don't record size or content type, so uploads save them as metadata for getInfo.
interface IStoredMetadata {
  contentType: string;
  contentLength: number;
}

export function createBlobService(openStore: OpenStore): IBlobService {
  return {
    blobExists,
    getInfo,
    listBlobs,
    uploadText,
    downloadText,
    deleteBlob,
  };

  async function blobExists(containerName: string, name: string): Promise<boolean> {
    return (await openStore(containerName).getMetadata(name)) !== null;
  }

  async function getInfo(containerName: string, name: string): Promise<IBlobDto | null> {
    const entry = await openStore(containerName).getMetadata(name);
    if (entry === null) {
      return null;
    }
    return toDto(name, readStoredMetadata(entry.metadata));
  }

  // Like the .NET ListBlobs over BlobItems without properties: names only, length -1, no content type.
  async function listBlobs(containerName: string, folder?: string): Promise<IBlobDto[]> {
    const prefix = folder ? `${folder.replace(/\/+$/, "")}/` : undefined;
    const { blobs } = await openStore(containerName).list({ prefix });
    return blobs.map((blob) => toDto(blob.key, null));
  }

  async function uploadText(containerName: string, content: string, contentType: string, filename: string): Promise<IBlobDto> {
    const metadata: IStoredMetadata = { contentType, contentLength: new TextEncoder().encode(content).length };
    await openStore(containerName).set(filename, content, { metadata: { ...metadata } });
    return toDto(filename, metadata);
  }

  async function downloadText(containerName: string, name: string): Promise<string | null> {
    return openStore(containerName).get(name);
  }

  async function deleteBlob(containerName: string, name: string): Promise<void> {
    await openStore(containerName).delete(name);
  }
}

function toDto(name: string, metadata: IStoredMetadata | null): IBlobDto {
  return {
    name,
    uri: null,
    contentLength: metadata?.contentLength ?? -1,
    contentType: metadata?.contentType ?? null,
  };
}

function readStoredMetadata(metadata: Record<string, unknown>): IStoredMetadata | null {
  const { contentType, contentLength } = metadata;
  if (typeof contentType !== "string" || typeof contentLength !== "number") {
    return null;
  }
  return { contentType, contentLength };
}
