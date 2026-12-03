# Webhook receivers

Two minimal receivers, one in TypeScript (Netlify Functions + Netlify Blobs) and one in .NET 10 (Web API + Azure Blob Storage), implementing the same contract. They are the test endpoint for the Apps Script sender and the basis of the live demo.

## Contract

Paths are relative to each receiver's base URL: the site root on Netlify, `/api/webhooks` in the .NET API.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/hooks/{endpoint}` | Receive a delivery. `{endpoint}` selects the secret. |
| `GET` | `/deliveries?endpoint={endpoint}&limit=20` | Recent deliveries as JSON, newest first (`limit` 1–100, default 20; omit `endpoint` for all). |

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
- Netlify: `WEBHOOK_SECRET_{ENDPOINT}` environment variable (e.g. `WEBHOOK_SECRET_JOBS`)

## Testing a deployed receiver

```bash
WEBHOOK_TEST_SECRET=<the endpoint's secret> node receivers/scripts/send-test.mjs <baseUrl> <endpoint>
```

Runs the contract cases (valid, duplicate, tampered, missing signature, signed non-JSON, unknown endpoint) and prints the newest deliveries. Base URLs: `https://<site>.netlify.app` or `https://<api>/api/webhooks`.

**Local .NET API over HTTPS:** Node does not use the Windows certificate store, so it rejects the ASP.NET Core development certificate. Export the certificate once and point Node at it (never set `NODE_TLS_REJECT_UNAUTHORIZED=0`, which turns off certificate checks entirely):

```powershell
dotnet dev-certs https --export-path "$env:TEMP\aspnet-dev.pem" --format PEM
$env:NODE_EXTRA_CA_CERTS = "$env:TEMP\aspnet-dev.pem"
node receivers/scripts/send-test.mjs https://localhost:5001/api/webhooks jobs
```

Use `localhost`, not `127.0.0.1`: the development certificate is issued for `localhost`.

## Test vectors

`test-vectors.json` holds a fixed secret, body and expected signature, plus a tampered body that must fail. Both receivers' tests and the Apps Script signer tests use the same file, so all three agree on the signature byte for byte. The secret in it is for tests only.
