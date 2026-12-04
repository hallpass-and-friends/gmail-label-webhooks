// What an endpoint's records turn into on the dispatch board; "generic" endpoints only appear in the technical view.
export type EndpointKind = "job" | "alert" | "bookkeeping" | "generic";

// Public endpoints appear on the demo board; private ones are seen only with their view key.
export type EndpointVisibility = "public" | "private";

export interface IEndpointConfig {
  name: string;
  label: string;
  kind: EndpointKind;
  visibility: EndpointVisibility;
  // The signing secret is kept as-is: verifying an HMAC needs the secret itself, not a hash of it.
  secret: string;
  // Only a hash of the view key is stored; the key itself is shown once, when the endpoint is created.
  viewKeyHash: string | null;
  createdAt: string;
  // Null for endpoints that never expire (the public demo).
  expiresAt: string | null;
}

export const endpointKinds: readonly EndpointKind[] = ["job", "alert", "bookkeeping", "generic"];
