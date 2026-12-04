import vectors from "../../test-vectors.json";
import { listDeliveries, receiveDelivery } from "../src/receiver";
import { privateEndpoint, receiverSetup } from "./support/receiver-setup";

describe("receiveDelivery", () => {
  it("accepts a signed delivery and stores its record", async () => {
    const deps = await receiverSetup.dependencies();
    const response = await receiveDelivery(receiverSetup.signedDelivery(), deps);
    const [record] = await listDeliveries(["jobs"], null, deps);

    expect(response).toEqual({ status: 200, body: { received: true, duplicate: false } });
    expect(record).toMatchObject({
      deliveryId: "18c2f4a9b7e1d203:work-order-to-jobs",
      endpoint: "jobs",
      signatureValid: true,
      duplicate: false,
      attempt: 1,
      bodyPreview: null,
    });
    expect(record?.payload).toEqual(JSON.parse(vectors.body));
  });

  it("flags the second arrival of the same delivery ID as a duplicate", async () => {
    const deps = await receiverSetup.dependencies();
    await receiveDelivery(receiverSetup.signedDelivery(), deps);
    const second = await receiveDelivery(receiverSetup.signedDelivery(), deps);
    const records = await listDeliveries(["jobs"], null, deps);

    expect(second).toEqual({ status: 200, body: { received: true, duplicate: true } });
    expect(records.map((record) => record.duplicate)).toEqual([true, false]);
  });

  it("rejects a tampered body with 401, records it, and does not mark the ID as seen", async () => {
    const deps = await receiverSetup.dependencies();
    const tampered = { ...receiverSetup.signedDelivery(), rawBody: vectors.tamperedBody };

    expect((await receiveDelivery(tampered, deps)).status).toBe(401);
    expect((await receiveDelivery(receiverSetup.signedDelivery(), deps)).body).toEqual({ received: true, duplicate: false });

    const [, rejected] = await listDeliveries(["jobs"], null, deps);
    expect(rejected).toMatchObject({ signatureValid: false, payload: null, bodyPreview: vectors.tamperedBody });
  });

  it("returns 404 for an unregistered endpoint, and for a malformed endpoint name", async () => {
    const deps = await receiverSetup.dependencies();

    expect((await receiveDelivery(receiverSetup.signedDelivery({ endpoint: "books" }), deps)).status).toBe(404);
    expect((await receiveDelivery(receiverSetup.signedDelivery({ endpoint: "../jobs" }), deps)).status).toBe(404);
  });

  it("returns 400 for a signed body that is not JSON, or a missing delivery ID", async () => {
    const deps = await receiverSetup.dependencies();

    expect((await receiveDelivery(receiverSetup.signedDelivery({ rawBody: "not json" }), deps)).status).toBe(400);
    expect((await receiveDelivery(receiverSetup.signedDelivery({ deliveryIdHeader: null }), deps)).status).toBe(400);
  });
});

describe("listDeliveries", () => {
  it("returns newest first, honoring the limit", async () => {
    const deps = await receiverSetup.dependencies();
    for (const id of ["a:r", "b:r", "c:r"]) {
      await receiveDelivery(receiverSetup.signedDelivery({ deliveryIdHeader: id }), deps);
    }

    const ids = (await listDeliveries(["jobs"], 2, deps)).map((record) => record.deliveryId);
    expect(ids).toEqual(["c:r", "b:r"]);
  });

  it("lists across the given endpoints, newest first", async () => {
    const deps = await receiverSetup.dependencies();
    await receiveDelivery(receiverSetup.signedDelivery(), deps);
    await receiveDelivery(receiverSetup.signedDelivery({ endpoint: "slack" }), deps);

    expect((await listDeliveries(["jobs", "slack"], null, deps)).map((record) => record.endpoint)).toEqual(["slack", "jobs"]);
  });
});

describe("receiveDelivery with expiring endpoints", () => {
  it("treats an expired endpoint as unknown", async () => {
    const deps = await receiverSetup.dependencies([privateEndpoint()]);
    const delivery = receiverSetup.signedDelivery({ endpoint: "acme-check" });

    expect((await receiveDelivery(delivery, deps)).status).toBe(200);
    deps.advance(15 * 24 * 60 * 60 * 1000);
    expect((await receiveDelivery(delivery, deps)).status).toBe(404);
  });
});


describe("follow-up after a delivery is accepted", () => {
  it("runs once for a new delivery, not for its duplicate, and never fails the delivery", async () => {
    const deps = await receiverSetup.dependencies();
    const calls: string[] = [];
    // The failure is the point of this test, so its warning is captured and checked instead of printed.
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    deps.onAccepted = async (endpoint) => {
      calls.push(endpoint.name);
      throw new Error("Slack is down");
    };

    try {
      expect((await receiveDelivery(receiverSetup.signedDelivery(), deps)).status).toBe(200);
      expect((await receiveDelivery(receiverSetup.signedDelivery(), deps)).status).toBe(200);
      expect(calls).toEqual(["jobs"]);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("Slack is down"));
    } finally {
      warn.mockRestore();
    }
  });
});