# .NET receiver

Copied from the private Hallpass API, where it runs as part of an existing ASP.NET Core (.NET 10) Web API. It implements the same contract as the Netlify receiver (see `../README.md`) and stores deliveries through the API's `IBlobService` (Azure Blob Storage).

## Files

| File | Purpose |
| --- | --- |
| `Webhooks/WebhookSignature.cs` | HMAC-SHA256 check with a constant-time compare |
| `Webhooks/WebhookReceiverService.cs` | Receive and list logic (mirrors `receive-delivery.ts` and `list-deliveries.ts`) |
| `Webhooks/WebhooksController.cs` | `POST /webhooks/hooks/{endpoint}` and `GET /webhooks/deliveries` |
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

```bash
dotnet user-secrets set "Webhooks:Secrets:jobs" "<secret>"
```

In Azure App Service, the same key is the app setting `Webhooks__Secrets__jobs`.
