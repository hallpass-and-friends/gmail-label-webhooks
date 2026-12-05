import { accessKeys, endpointKinds, isActive, type EndpointKind, type EndpointVisibility, type IEndpointConfig } from "../endpoints";
import { endpointPattern, storageKeys, type IReceiverDependencies, type IReceiverResponse } from "../receiver";

const defaultPrivateDays = 14;
const dayInMs = 24 * 60 * 60 * 1000;

export interface IAdminRequest {
  method: string;
  name: string | null;
  // True for POST /admin/endpoints/{name}/view-key, which issues a new view key.
  rotateViewKey?: boolean;
  body: unknown;
  authorization: string | null;
}

interface ICreateRequest {
  name: string;
  label: string;
  kind: EndpointKind;
  visibility: EndpointVisibility;
  secret: string | null;
  expiresInDays: number | null;
}

// Admin API for endpoints, protected by ADMIN_TOKEN (Authorization: Bearer <token>).
// GET lists, POST creates, POST …/{name}/view-key issues a new view key, DELETE removes an endpoint with its deliveries.
export async function manageEndpoints(
  request: IAdminRequest,
  adminToken: string | undefined,
  baseUrl: string,
  deps: IReceiverDependencies,
): Promise<IReceiverResponse> {
  const token = request.authorization?.replace(/^Bearer\s+/i, "") ?? null;
  if (!accessKeys.matchesToken(token, adminToken)) {
    return { status: 401, body: { error: "Admin token missing or wrong." } };
  }

  if (request.method === "GET") {
    return { status: 200, body: { endpoints: await listSummaries(deps) } };
  }
  if (request.method === "POST" && request.rotateViewKey && request.name) {
    return rotateViewKey(request.name, baseUrl, deps);
  }
  if (request.method === "POST" && !request.name) {
    return createEndpoint(request.body, baseUrl, deps);
  }
  if (request.method === "DELETE" && request.name) {
    return deleteEndpoint(request.name, deps);
  }
  return { status: 405, body: { error: "Use GET, POST, POST /admin/endpoints/{name}/view-key, or DELETE /admin/endpoints/{name}." } };
}

// Never includes the signing secret or the view key hash.
async function listSummaries(deps: IReceiverDependencies): Promise<Record<string, unknown>[]> {
  const now = deps.now();
  return (await deps.endpoints.list()).map((config) => ({
    name: config.name,
    label: config.label,
    kind: config.kind,
    visibility: config.visibility,
    createdAt: config.createdAt,
    expiresAt: config.expiresAt,
    active: isActive(config, now),
  }));
}

async function createEndpoint(body: unknown, baseUrl: string, deps: IReceiverDependencies): Promise<IReceiverResponse> {
  const parsed = parseCreateRequest(body);
  if (typeof parsed === "string") {
    return { status: 400, body: { error: parsed } };
  }
  if (await deps.endpoints.get(parsed.name)) {
    return { status: 409, body: { error: `Endpoint "${parsed.name}" already exists.` } };
  }

  const now = deps.now();
  const viewKey = parsed.visibility === "private" ? accessKeys.newViewKey() : null;
  const days = parsed.expiresInDays ?? (parsed.visibility === "private" ? defaultPrivateDays : null);
  const config: IEndpointConfig = {
    name: parsed.name,
    label: parsed.label,
    kind: parsed.kind,
    visibility: parsed.visibility,
    secret: parsed.secret ?? accessKeys.newSecret(),
    viewKeyHash: viewKey === null ? null : accessKeys.hash(viewKey),
    createdAt: now.toISOString(),
    expiresAt: days === null ? null : new Date(now.getTime() + days * dayInMs).toISOString(),
  };
  await deps.endpoints.save(config);

  // The only time the secret and view key are returned; afterwards only their effects are visible.
  return {
    status: 201,
    body: {
      name: config.name,
      hookUrl: `${baseUrl}/hooks/${config.name}`,
      secret: config.secret,
      viewKey,
      viewUrl: viewKey === null ? `${baseUrl}/` : `${baseUrl}/view.html?endpoint=${config.name}`,
      expiresAt: config.expiresAt,
    },
  };
}

// For a lost or leaked view key. The old key stops working at once; the signing secret is unchanged,
// so the client's Script Properties keep working.
async function rotateViewKey(name: string, baseUrl: string, deps: IReceiverDependencies): Promise<IReceiverResponse> {
  const config = await deps.endpoints.get(name);
  if (!config) {
    return { status: 404, body: { error: `Endpoint "${name}" does not exist.` } };
  }
  if (config.visibility !== "private") {
    return { status: 400, body: { error: `Endpoint "${name}" is public; public endpoints have no view key.` } };
  }
  const viewKey = accessKeys.newViewKey();
  await deps.endpoints.save({ ...config, viewKeyHash: accessKeys.hash(viewKey) });
  return { status: 200, body: { name, viewKey, viewUrl: `${baseUrl}/view.html?endpoint=${name}` } };
}

async function deleteEndpoint(name: string, deps: IReceiverDependencies): Promise<IReceiverResponse> {
  if (!(await deps.endpoints.get(name))) {
    return { status: 404, body: { error: `Endpoint "${name}" does not exist.` } };
  }
  const records = await deps.blobs.listBlobs(storageKeys.container, storageKeys.deliveriesFolder(name));
  for (const record of records) {
    await deps.blobs.deleteBlob(storageKeys.container, record.name);
  }
  await deps.endpoints.remove(name);
  return { status: 200, body: { deleted: name, recordsRemoved: records.length } };
}

// A string result is the validation message.
function parseCreateRequest(body: unknown): ICreateRequest | string {
  if (typeof body !== "object" || body === null) {
    return "Body must be a JSON object.";
  }
  const input = body as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name : "";
  if (!endpointPattern.test(name)) {
    return "name is required: lowercase letters, numbers and dashes.";
  }
  const kind = input.kind ?? "generic";
  if (typeof kind !== "string" || !endpointKinds.includes(kind as EndpointKind)) {
    return `kind must be one of: ${endpointKinds.join(", ")}.`;
  }
  const visibility = input.visibility ?? "private";
  if (visibility !== "public" && visibility !== "private") {
    return 'visibility must be "public" or "private".';
  }
  if (input.secret !== undefined && (typeof input.secret !== "string" || input.secret.length < 32)) {
    return "secret, when given, must be at least 32 characters.";
  }
  const days = input.expiresInDays;
  if (days !== undefined && days !== null && (typeof days !== "number" || days <= 0)) {
    return "expiresInDays must be a positive number, or null for no expiry.";
  }
  return {
    name,
    label: typeof input.label === "string" && input.label.trim() !== "" ? input.label.trim() : name,
    kind: kind as EndpointKind,
    visibility,
    secret: typeof input.secret === "string" ? input.secret : null,
    expiresInDays: typeof days === "number" ? days : null,
  };
}
