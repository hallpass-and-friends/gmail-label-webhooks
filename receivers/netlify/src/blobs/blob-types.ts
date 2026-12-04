// Mirrors BlobDto in the .NET API. Netlify Blobs have no public URL, so uri is null here.
export interface IBlobDto {
  name: string;
  uri: string | null;
  contentLength: number;
  contentType: string | null;
}

// The subset of the .NET IBlobService the receiver needs, same names without the Async suffix.
export interface IBlobService {
  blobExists(containerName: string, name: string): Promise<boolean>;
  getInfo(containerName: string, name: string): Promise<IBlobDto | null>;
  listBlobs(containerName: string, folder?: string): Promise<IBlobDto[]>;
  uploadText(containerName: string, content: string, contentType: string, filename: string): Promise<IBlobDto>;
  downloadText(containerName: string, name: string): Promise<string | null>;
  // Mirrors the DeleteBlobAsync the .NET interface has (commented out there); deleting a missing blob is not an error.
  deleteBlob(containerName: string, name: string): Promise<void>;
}

// The few Netlify Blobs store calls the service uses; a real Store satisfies it, and tests use an in-memory fake.
export interface IBlobStore {
  get(key: string): Promise<string | null>;
  set(key: string, data: string, options: { metadata: Record<string, unknown> }): Promise<unknown>;
  getMetadata(key: string): Promise<{ metadata: Record<string, unknown> } | null>;
  list(options: { prefix?: string }): Promise<{ blobs: { key: string }[] }>;
  delete(key: string): Promise<void>;
}

export type OpenStore = (containerName: string) => IBlobStore;
