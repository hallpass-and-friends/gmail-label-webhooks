# .NET receiver

Copied from the private Hallpass API, where it runs as part of an existing ASP.NET Core (.NET 10) Web API. It implements the same contract as the Netlify receiver (see `../README.md`) and stores deliveries through the API's `IBlobService` (Azure Blob Storage).

## Files

| File | Purpose |
| --- | --- |
| `Webhooks/WebhookSignature.cs` | HMAC-SHA256 check with a constant-time compare |
| `Webhooks/WebhookReceiverService.cs` | Receive and list logic (mirrors `receive-delivery.ts` and `list-deliveries.ts`) |
| `Webhooks/WebhooksController.cs` | `POST /api/webhooks/hooks/{endpoint}` and `GET /api/webhooks/deliveries` |
| `Webhooks/WebhookOptions.cs` | Per-endpoint secrets from configuration |
| `Webhooks/DeliveryModels.cs` | Delivery record and request/response models |
| `Tests/WebhookSignatureTests.cs` | xUnit tests against the shared `test-vectors.json` |

## Registration (Program.cs)

```csharp
builder.Services.Configure<WebhookOptions>(builder.Configuration.GetSection(WebhookOptions.SectionName));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<IWebhookReceiverService, WebhookReceiverService>();
```

## Secrets

One per endpoint, lowercase to match the URL:

```bash
dotnet user-secrets set "Webhooks:Secrets:jobs" "<secret>"
dotnet user-secrets set "Webhooks:Secrets:slack" "<secret>"
dotnet user-secrets set "Webhooks:Secrets:books" "<secret>"
```

In Azure App Service, the same keys are app settings named `Webhooks__Secrets__jobs` and so on.

## Running locally

Use the Kestrel launch profile (`https://localhost:5001`), not IIS Express: IIS Express presents its own certificate, which the Node test script won't trust. Base URL for `send-test.mjs`: `https://localhost:5001/api/webhooks`.

```powershell
dotnet dev-certs https --export-path "$env:TEMP\aspnet-dev.pem" --format PEM
$env:NODE_EXTRA_CA_CERTS = "$env:TEMP\aspnet-dev.pem"
$env:WEBHOOK_TEST_SECRET = "<the jobs secret>"
node receivers/scripts/send-test.mjs https://localhost:5001/api/webhooks jobs
```