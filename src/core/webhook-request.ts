import type { IRule } from "./rule-types";
import type { IWebhookPayload } from "./webhook-payload";

// Headers this script sets; a rule's own headers can never replace them (that would break or fake the signature).
// Check rules rejects them up front; the filter below is the second line of defense.
export const reservedHeaderNames: readonly string[] = ["content-type", "x-signature", "x-delivery-id"];

export const webhookContentType = "application/json; charset=utf-8";

export interface IWebhookRequest {
  deliveryId: string;
  url: string;
  // UrlFetchApp takes the content type as its own option and ignores a Content-Type header, so it is kept separate.
  contentType: string;
  headers: Record<string, string>;
  body: string;
}

// The body is serialized once here and signed as-is, so the signature covers exactly what is sent.
export function buildWebhookRequest(payload: IWebhookPayload, rule: IRule, sign: (body: string) => string): IWebhookRequest {
  const body = JSON.stringify(payload);
  const ruleHeaders = Object.fromEntries(
    Object.entries(rule.headers).filter(([name]) => !reservedHeaderNames.includes(name.toLowerCase())),
  );

  return {
    deliveryId: payload.deliveryId,
    url: rule.webhookUrl,
    contentType: webhookContentType,
    headers: {
      ...ruleHeaders,
      "X-Signature": sign(body),
      "X-Delivery-Id": payload.deliveryId,
    },
    body,
  };
}
