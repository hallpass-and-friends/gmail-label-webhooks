import vectors from "../../test-vectors.json";
import { manageEndpoints, type IAdminRequest } from "../src/admin";
import { cleanup, listPublicDeliveries, receiveDelivery, viewEndpoint } from "../src/receiver";
import { privateEndpoint, receiverSetup } from "./support/receiver-setup";

const adminToken = "admin-token-for-tests";
const baseUrl = "https://receiver.example";
const day = 24 * 60 * 60 * 1000;

function admin(overrides: Partial<IAdminRequest>): IAdminRequest {
  return { method: "GET", name: null, body: null, authorization: `Bearer ${adminToken}`, ...overrides };
}

describe("public listing", () => {
  it("never includes private endpoints", async () => {
    const deps = await receiverSetup.dependencies([privateEndpoint()]);
    await receiveDelivery(receiverSetup.signedDelivery(), deps);
    await receiveDelivery(receiverSetup.signedDelivery({ endpoint: "acme-check" }), deps);

    expect((await listPublicDeliveries(null, null, deps)).map((record) => record.endpoint)).toEqual(["jobs"]);
    expect(await listPublicDeliveries("acme-check", null, deps)).toEqual([]);
  });
});

describe("viewEndpoint", () => {
  it("shows a private endpoint's deliveries with the right key only", async () => {
    const deps = await receiverSetup.dependencies([privateEndpoint()]);
    await receiveDelivery(receiverSetup.signedDelivery({ endpoint: "acme-check" }), deps);

    const allowed = await viewEndpoint("acme-check", receiverSetup.viewKey, deps);
    expect(allowed.status).toBe(200);
    expect(allowed.body).toMatchObject({ endpoint: { name: "acme-check", label: "Acme installation check" } });
    expect(allowed.body.deliveries).toHaveLength(1);
    expect(allowed.body.board).toEqual({ jobs: [], alerts: [], bookkeeping: [] });
    expect(JSON.stringify(allowed.body)).not.toContain(vectors.secret);
  });

  it.each<[string, string, string]>([
    ["wrong key", "acme-check", "nope"],
    ["unknown endpoint", "nobody", "test-view-key"],
    ["public endpoint (no view key)", "jobs", "test-view-key"],
  ])("answers 401 the same way for a %s", async (_name, endpoint, key) => {
    const deps = await receiverSetup.dependencies([privateEndpoint()]);

    expect(await viewEndpoint(endpoint, key, deps)).toEqual({ status: 401, body: { error: "Unknown endpoint or wrong view key." } });
  });
});

describe("manageEndpoints", () => {
  it("rejects a missing or wrong admin token", async () => {
    const deps = await receiverSetup.dependencies();

    expect((await manageEndpoints(admin({ authorization: null }), adminToken, baseUrl, deps)).status).toBe(401);
    expect((await manageEndpoints(admin({ authorization: "Bearer guess" }), adminToken, baseUrl, deps)).status).toBe(401);
    expect((await manageEndpoints(admin({}), undefined, baseUrl, deps)).status).toBe(401);
  });

  it("creates a private check endpoint that expires in 14 days and returns its secret and view key once", async () => {
    const deps = await receiverSetup.dependencies();
    const created = await manageEndpoints(admin({ method: "POST", body: { name: "acme-check", label: "Acme" } }), adminToken, baseUrl, deps);

    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      name: "acme-check",
      hookUrl: "https://receiver.example/hooks/acme-check",
      viewUrl: "https://receiver.example/view.html?endpoint=acme-check",
    });
    const { secret, viewKey, expiresAt } = created.body as { secret: string; viewKey: string; expiresAt: string };
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(Date.parse(expiresAt) - receiverSetup.start.getTime()).toBeGreaterThan(13.9 * day);
    expect((await viewEndpoint("acme-check", viewKey, deps)).status).toBe(200);

    const listed = await manageEndpoints(admin({}), adminToken, baseUrl, deps);
    expect(JSON.stringify(listed.body)).not.toContain(secret);
  });

  it("can register a public demo endpoint with an existing secret and no expiry", async () => {
    const deps = await receiverSetup.dependencies();
    const created = await manageEndpoints(
      admin({ method: "POST", body: { name: "books", kind: "bookkeeping", visibility: "public", secret: vectors.secret } }),
      adminToken,
      baseUrl,
      deps,
    );

    expect(created.body).toMatchObject({ secret: vectors.secret, viewKey: null, expiresAt: null });
  });

  it.each<[string, Record<string, unknown>, number]>([
    ["a duplicate name", { name: "jobs" }, 409],
    ["a bad name", { name: "Acme Check" }, 400],
    ["an unknown kind", { name: "x", kind: "pager" }, 400],
    ["a short secret", { name: "x", secret: "short" }, 400],
  ])("rejects %s", async (_name, body, status) => {
    const deps = await receiverSetup.dependencies();

    expect((await manageEndpoints(admin({ method: "POST", body }), adminToken, baseUrl, deps)).status).toBe(status);
  });

  it("issues a new view key: the old one stops working, the secret stays the same", async () => {
    const deps = await receiverSetup.dependencies([privateEndpoint()]);
    const rotated = await manageEndpoints(admin({ method: "POST", name: "acme-check", rotateViewKey: true }), adminToken, baseUrl, deps);
    const { viewKey } = rotated.body as { viewKey: string };

    expect(rotated.status).toBe(200);
    expect(rotated.body).toMatchObject({ name: "acme-check", viewUrl: "https://receiver.example/view.html?endpoint=acme-check" });
    expect((await viewEndpoint("acme-check", receiverSetup.viewKey, deps)).status).toBe(401);
    expect((await viewEndpoint("acme-check", viewKey, deps)).status).toBe(200);
    expect((await deps.endpoints.get("acme-check"))?.secret).toBe(vectors.secret);
  });

  it.each<[string, string, number]>([
    ["a public endpoint", "jobs", 400],
    ["an unknown endpoint", "nobody", 404],
  ])("refuses to rotate the view key of %s", async (_name, name, status) => {
    const deps = await receiverSetup.dependencies();

    expect((await manageEndpoints(admin({ method: "POST", name, rotateViewKey: true }), adminToken, baseUrl, deps)).status).toBe(status);
  });

  it("deletes an endpoint together with its deliveries", async () => {
    const deps = await receiverSetup.dependencies([privateEndpoint()]);
    await receiveDelivery(receiverSetup.signedDelivery({ endpoint: "acme-check" }), deps);

    const deleted = await manageEndpoints(admin({ method: "DELETE", name: "acme-check" }), adminToken, baseUrl, deps);
    expect(deleted.body).toEqual({ deleted: "acme-check", recordsRemoved: 1 });
    expect(await deps.endpoints.get("acme-check")).toBeNull();
  });
});

describe("cleanup", () => {
  it("removes expired endpoints with their records, and records older than 30 days elsewhere", async () => {
    const deps = await receiverSetup.dependencies([privateEndpoint()]);
    await receiveDelivery(receiverSetup.signedDelivery(), deps);
    await receiveDelivery(receiverSetup.signedDelivery({ endpoint: "acme-check" }), deps);
    deps.advance(20 * day);
    await receiveDelivery(receiverSetup.signedDelivery({ deliveryIdHeader: "newer:r" }), deps);
    deps.advance(15 * day);

    const result = await cleanup(deps);

    expect(result).toEqual({ endpointsRemoved: ["acme-check"], recordsRemoved: 2 });
    expect((await listPublicDeliveries("jobs", null, deps)).map((record) => record.deliveryId)).toEqual(["newer:r"]);
  });
});
