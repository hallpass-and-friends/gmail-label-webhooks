# Webhook receivers

Two minimal receivers, one in TypeScript (Netlify Functions + Netlify Blobs) and one in .NET 10 (Web API + Azure Blob Storage), implementing the same contract. They are the test endpoint for the Apps Script sender and the basis of the live demo.

## Contract

Paths are relative to each receiver's base URL: the site root on Netlify, `/api/webhooks` in the .NET API.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/hooks/{endpoint}` | Receive a delivery. `{endpoint}` selects the secret. |
| `GET` | `/deliveries?endpoint={endpoint}&limit=20` | Recent deliveries as JSON, newest first (`limit` 1–100, default 20; omit `endpoint` for all). On Netlify, public endpoints only. |

### Endpoint names

An endpoint name is arbitrary: any lowercase letters, numbers and dashes, as long as a secret is configured for it. It does two things: it is the last part of the URL, and it selects which secret verifies the signature. The demo uses three names, one per downstream system of the fictional client, Tidewater Home Services:

| Endpoint | Stands for | Sample rule |
| --- | --- | --- |
| `jobs` | Tidewater's job management system | `work-order-to-jobs` |
| `slack` | Tidewater's Slack | `urgent-to-slack` |
| `books` | The bookkeeper's n8n | `invoice-to-books` |

### POST /hooks/{endpoint}

Request headers set by the sender:

- `Content-Type: application/json`
- `X-Signature: sha256=<hex HMAC-SHA256 of the raw body, keyed with the endpoint's secret>`
- `X-Delivery-Id: <messageId:ruleId>`

Processing:

1. Read the raw body as UTF-8 text before any JSON parsing; the signature covers those exact bytes.
2. Verify the signature with a constant-time comparison. This happens before JSON parsing, so an unsigned or tampered body never reaches the parser.
3. Check `by-id/{deliveryId}.json` to flag duplicates, then write it if new (signed deliveries only).
4. Store a delivery record (below) whether or not the signature is valid.

Responses:

| Status | When |
| --- | --- |
| `200` | Signature valid (duplicates included; the record is flagged) |
| `400` | Signature valid, but the body is not valid JSON or `X-Delivery-Id` is missing |
| `401` | Signature missing or invalid |
| `404` | Unknown endpoint (no secret configured) |

### Delivery record

```json
{
  "deliveryId": "18c2f4a9b7e1d203:work-order-to-jobs",
  "endpoint": "jobs",
  "receivedAt": "2026-12-02T21:15:03.120Z",
  "signatureValid": true,
  "duplicate": false,
  "attempt": 1,
  "payload": { }
}
```

## Storage layout

Container / store: `webhook-deliveries`

| Key | Content |
| --- | --- |
| `deliveries/{endpoint}/{receivedAt}_{deliveryId}.json` | Delivery record. ISO timestamps sort as text, so a folder listing is in time order. |
| `by-id/{deliveryId}.json` | Duplicate marker (`{"receivedAt": "…"}`). A `.json` name so Azure's accepted-extension check allows it. Written only for signed deliveries, so a forged request cannot block a real one. |

## Secrets

Never committed. One per endpoint:

- .NET: `Webhooks:Secrets:{endpoint}`, with the endpoint in lowercase as in the URL (user secrets locally, app settings when deployed)
- Netlify: stored with the endpoint in the endpoint registry (below), created through the admin API

## Netlify only: endpoint registry and installation checks

The Netlify receiver keeps its endpoints in a registry (Netlify Blobs store `webhook-endpoints`), so a new endpoint needs no redeploy. Each endpoint has a label, a kind (`job`, `alert`, `bookkeeping`, `generic`), a visibility and an optional expiry.

| Visibility | Who sees its deliveries | Typical use |
| --- | --- | --- |
| `public` | Anyone, on the demo page and `GET /deliveries` | The Tidewater demo (`jobs`, `slack`, `books`), no expiry |
| `private` | Only someone with its **view key**, through `POST /view` or `view.html` | A client's installation check; expires after 14 days by default |

The view key is read-only and separate from the signing secret, so it can be emailed to a client; only its hash is stored. The signing secret belongs in the client's Script Properties and is never typed into a web page.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/board` | The public dispatch board's data: public endpoints' deliveries turned into work orders, urgent alerts and bookkeeping copies by endpoint kind. Computed on every request, nothing extra stored. |
| `POST` | `/view` | Body `{ "endpoint": "…", "key": "…" }` → that endpoint's recent deliveries and its board. Wrong key, unknown or expired endpoint all answer `401` the same way. |
| `GET` / `POST` / `DELETE` | `/admin/endpoints[/{name}]` | List, create, or delete (with its deliveries). Requires `Authorization: Bearer <ADMIN_TOKEN>`. |
| `POST` | `/admin/endpoints/{name}/view-key` | Issue a new view key for a private endpoint (lost or leaked key). The old key stops working; the signing secret is unchanged. |

Pages: `index.html` is the public Tidewater dispatch board (with a technical view of raw deliveries); `view.html` is the private installation-check view, which keeps the view key in memory only; each delivery there can be expanded to show exactly what arrived (the payload, or the start of a rejected body). The public technical view shows summaries only.

When `SLACK_WEBHOOK_URL` is set, signed first-time deliveries to a **public** `alert` endpoint are also posted to Slack in Slack's own message format. A Slack failure is logged and never fails the delivery.

A scheduled function runs daily: expired endpoints are removed together with their deliveries, and every endpoint keeps 30 days of records.

```bash
# Environment: RECEIVER_URL=https://<site>.netlify.app  ADMIN_TOKEN=<the site's ADMIN_TOKEN>
node receivers/scripts/endpoints.mjs create acme-check --label "Acme Plumbing"      # private, 14 days
node receivers/scripts/endpoints.mjs create jobs --kind job --public --secret <existing secret>
node receivers/scripts/endpoints.mjs list
node receivers/scripts/endpoints.mjs rotate-key acme-check                           # new view key, same secret
node receivers/scripts/endpoints.mjs delete acme-check
```

`create` prints the hook URL, the signing secret and (for private endpoints) the view page and view key. They are shown once.

The .NET receiver implements the core contract only; endpoints there come from configuration.

## Testing a deployed receiver

```bash
WEBHOOK_TEST_SECRET=<the endpoint's secret> node receivers/scripts/send-test.mjs <baseUrl> <endpoint>
```

Runs the contract cases (valid, duplicate, tampered, missing signature, signed non-JSON, unknown endpoint) and prints the newest deliveries. For a private Netlify endpoint, also set `WEBHOOK_VIEW_KEY` so the listing goes through `/view`. Base URLs: `https://<site>.netlify.app` or `https://<api>/api/webhooks`.

**Local .NET API over HTTPS:** Node does not use the Windows certificate store, so it rejects the ASP.NET Core development certificate. Export the certificate once and point Node at it (never set `NODE_TLS_REJECT_UNAUTHORIZED=0`, which turns off certificate checks entirely):

```powershell
dotnet dev-certs https --export-path "$env:TEMP\aspnet-dev.pem" --format PEM
$env:NODE_EXTRA_CA_CERTS = "$env:TEMP\aspnet-dev.pem"
node receivers/scripts/send-test.mjs https://localhost:5001/api/webhooks jobs
```

Use `localhost`, not `127.0.0.1`: the development certificate is issued for `localhost`.

## Test vectors

`test-vectors.json` holds a fixed secret, body and expected signature, plus a tampered body that must fail. Both receivers' tests and the Apps Script signer tests use the same file, so all three agree on the signature byte for byte. The secret in it is for tests only.
