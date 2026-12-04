import { isActive } from "../endpoints";
import type { IDeliveryRecord, IIncomingDelivery, IReceiverDependencies, IReceiverResponse } from "./delivery-types";
import { endpointPattern } from "./endpoint-pattern";
import { verifySignature } from "./signature";
import { storageKeys } from "./storage-keys";

const previewLength = 500;

export async function receiveDelivery(incoming: IIncomingDelivery, deps: IReceiverDependencies): Promise<IReceiverResponse> {
  const { endpoint, rawBody, signatureHeader, deliveryIdHeader } = incoming;
  const now = deps.now();
  const config = endpointPattern.test(endpoint) ? await deps.endpoints.get(endpoint) : null;
  // An expired check endpoint answers exactly like one that never existed.
  if (config === null || !isActive(config, now)) {
    return { status: 404, body: { error: "Unknown endpoint." } };
  }
  const { secret } = config;

  const receivedAt = now.toISOString();

  // Checked before parsing, so an unsigned or tampered body never reaches the JSON parser.
  if (!verifySignature(rawBody, signatureHeader, secret)) {
    await saveRecord(deps, {
      deliveryId: deliveryIdHeader ?? "unknown",
      endpoint,
      receivedAt,
      signatureValid: false,
      duplicate: false,
      attempt: null,
      payload: null,
      bodyPreview: rawBody.slice(0, previewLength),
    });
    return { status: 401, body: { error: "Invalid signature." } };
  }

  const payload = parseJson(rawBody);
  if (payload === undefined || !deliveryIdHeader) {
    return { status: 400, body: { error: "Body must be JSON and X-Delivery-Id is required." } };
  }

  // Only signed deliveries can mark an ID as seen; a forged request must not block a real one.
  const markerKey = storageKeys.deliveryMarker(deliveryIdHeader);
  const duplicate = await deps.blobs.blobExists(storageKeys.container, markerKey);
  if (!duplicate) {
    await deps.blobs.uploadText(storageKeys.container, JSON.stringify({ receivedAt }), "application/json", markerKey);
  }

  await saveRecord(deps, {
    deliveryId: deliveryIdHeader,
    endpoint,
    receivedAt,
    signatureValid: true,
    duplicate,
    attempt: readAttempt(payload),
    payload,
    bodyPreview: null,
  });

  // A failing follow-up never turns an accepted delivery into an error; the sender would retry for nothing.
  if (!duplicate && deps.onAccepted) {
    try {
      await deps.onAccepted(config, payload);
    } catch (error) {
      console.warn(`Follow-up for ${deliveryIdHeader} failed: ${String(error)}`);
    }
  }

  return { status: 200, body: { received: true, duplicate } };
}

async function saveRecord(deps: IReceiverDependencies, record: IDeliveryRecord): Promise<void> {
  const key = storageKeys.deliveryRecord(record.endpoint, record.receivedAt, record.deliveryId);
  await deps.blobs.uploadText(storageKeys.container, JSON.stringify(record), "application/json", key);
}

// Undefined means "not JSON"; null is a valid JSON value.
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function readAttempt(payload: unknown): number | null {
  if (typeof payload === "object" && payload !== null && "attempt" in payload && typeof payload.attempt === "number") {
    return payload.attempt;
  }
  return null;
}
