import { createBlobService } from "../src/blobs";
import { createMemoryStores } from "./support/memory-store";

const container = "webhook-deliveries";

function setup() {
  return createBlobService(createMemoryStores());
}

describe("blob service", () => {
  it("uploads text and reports its info", async () => {
    const blobs = setup();
    const dto = await blobs.uploadText(container, '{"a":"é"}', "application/json", "deliveries/jobs/one.json");

    // "é" is two bytes in UTF-8, so length is bytes, not characters.
    expect(dto).toEqual({ name: "deliveries/jobs/one.json", uri: null, contentLength: 10, contentType: "application/json" });
    expect(await blobs.getInfo(container, "deliveries/jobs/one.json")).toEqual(dto);
  });

  it("downloads what was uploaded, and null for a missing blob", async () => {
    const blobs = setup();
    await blobs.uploadText(container, "hello", "text/plain", "a.txt");

    expect(await blobs.downloadText(container, "a.txt")).toBe("hello");
    expect(await blobs.downloadText(container, "missing.txt")).toBeNull();
  });

  it("knows whether a blob exists", async () => {
    const blobs = setup();
    await blobs.uploadText(container, "x", "text/plain", "by-id/abc");

    expect(await blobs.blobExists(container, "by-id/abc")).toBe(true);
    expect(await blobs.blobExists(container, "by-id/def")).toBe(false);
  });

  it("lists a folder, with or without a trailing slash, in name order", async () => {
    const blobs = setup();
    await blobs.uploadText(container, "2", "text/plain", "deliveries/jobs/2026-12-02T10.json");
    await blobs.uploadText(container, "1", "text/plain", "deliveries/jobs/2026-12-01T10.json");
    await blobs.uploadText(container, "s", "text/plain", "deliveries/slack/2026-12-01T10.json");

    const names = (await blobs.listBlobs(container, "deliveries/jobs")).map((dto) => dto.name);

    expect(names).toEqual(["deliveries/jobs/2026-12-01T10.json", "deliveries/jobs/2026-12-02T10.json"]);
    expect(await blobs.listBlobs(container, "deliveries/jobs/")).toHaveLength(2);
    expect(await blobs.listBlobs(container)).toHaveLength(3);
  });

    it("treats the folder as a folder, not a name prefix", async () => {
    const blobs = setup();
    await blobs.uploadText(container, "a", "text/plain", "deliveries/jobs/one.json");
    await blobs.uploadText(container, "b", "text/plain", "deliveries/jobs-2/one.json");

    expect((await blobs.listBlobs(container, "deliveries/jobs")).map((dto) => dto.name)).toEqual(["deliveries/jobs/one.json"]);
  });

  it("keeps containers separate", async () => {
    const blobs = setup();
    await blobs.uploadText("one", "x", "text/plain", "a.txt");

    expect(await blobs.blobExists("two", "a.txt")).toBe(false);
  });
});
