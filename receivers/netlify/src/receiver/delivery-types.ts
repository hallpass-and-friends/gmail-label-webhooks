import type { IBlobService } from "../blobs";
import type { IEndpointConfig, IEndpointRegistry } from "../endpoints";

export interface IDeliveryRecord {
  deliveryId: string;
  endpoint: string;
  receivedAt: string;
  signatureValid: boolean;
  duplicate: boolean;
  attempt: number | null;
  payload: unknown;
  // Only for rejected deliveries: the start of the body, since it was never parsed.
  bodyPreview: string | null;
}

export interface IIncomingDelivery {
  endpoint: string;
  rawBody: string;
  signatureHeader: string | null;
  deliveryIdHeader: string | null;
}

export interface IReceiverResponse {
  status: number;
  body: Record<string, unknown>;
}

export interface IReceiverDependencies {
  blobs: IBlobService;
  endpoints: IEndpointRegistry;
  now(): Date;
  // Optional follow-up for a signed, first-time delivery (e.g. forwarding an alert to Slack).
  onAccepted?(endpoint: IEndpointConfig, payload: unknown): Promise<void>;
}
