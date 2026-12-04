import { buildPayload, buildWebhookRequest, webhookContentType } from "../src/core";
import { factories } from "./support/factories";

const sentAt = new Date("2026-12-03T17:00:00Z");

describe("buildWebhookRequest", () => {
  it("signs exactly the body it sends", () => {
    const signed: string[] = [];
    const request = buildWebhookRequest(buildPayload(factories.message(), factories.rule(), 1, sentAt), factories.rule(), (body) => {
      signed.push(body);
      return "sha256=abc";
    });

    expect(signed).toEqual([request.body]);
    expect(JSON.parse(request.body).deliveryId).toBe("18c2f4a9b7e1d203:work-order-to-jobs");
  });

  it("sets the URL, content type and our headers", () => {
    const rule = factories.rule();
    const request = buildWebhookRequest(buildPayload(factories.message(), rule, 1, sentAt), rule, () => "sha256=abc");

    expect(request).toMatchObject({
      deliveryId: "18c2f4a9b7e1d203:work-order-to-jobs",
      url: "https://jobs.example.com/hooks/email",
      contentType: webhookContentType,
      headers: { "X-Signature": "sha256=abc", "X-Delivery-Id": "18c2f4a9b7e1d203:work-order-to-jobs" },
    });
  });

  it("keeps a rule's own headers but never lets them replace ours, whatever their case", () => {
    const rule = factories.rule({
      headers: { "X-Source": "gmail", "x-signature": "forged", "X-DELIVERY-ID": "forged", "content-type": "text/plain" },
    });
    const { headers } = buildWebhookRequest(buildPayload(factories.message(), rule, 1, sentAt), rule, () => "sha256=real");

    expect(headers).toEqual({
      "X-Source": "gmail",
      "X-Signature": "sha256=real",
      "X-Delivery-Id": "18c2f4a9b7e1d203:work-order-to-jobs",
    });
  });
});
