using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
// Add the using for your IBlobService namespace here.

namespace Hallpass.Webhooks;

public interface IWebhookReceiverService
{
	Task<ReceiverResponse> ReceiveAsync(IncomingDelivery incoming);
	Task<IReadOnlyList<DeliveryRecord>> ListAsync(string endpoint, int? limit);
}


public sealed class WebhookReceiverService : IWebhookReceiverService
{
    private const string Container = "webhook-deliveries";
    private const int PreviewLength = 500;
    private const int DefaultLimit = 20;
    private const int MaxLimit = 100;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly IBlobService _blobs;
    private readonly IOptions<WebhookOptions> _options;
    private readonly TimeProvider _time;

    public WebhookReceiverService(IBlobService blobs, IOptions<WebhookOptions> options, TimeProvider time)
    {
        _blobs = blobs;
        _options = options;
        _time = time;
    }

    // Endpoint names become part of storage keys, so only simple names are accepted.
    private static readonly Regex EndpointPattern = new("^[a-z0-9-]+$", RegexOptions.Compiled);

    public async Task<ReceiverResponse> ReceiveAsync(IncomingDelivery incoming)
    {
        var secret = FindSecret(incoming.Endpoint);
        if (secret == null)
        {
            return new ReceiverResponse(404, new { error = "Unknown endpoint." });
        }

        var receivedAt = FormatTimestamp(_time.GetUtcNow());

        // Checked before parsing, so an unsigned or tampered body never reaches the JSON parser.
        if (!WebhookSignature.Verify(incoming.RawBody, incoming.SignatureHeader, secret))
        {
            await SaveRecordAsync(new DeliveryRecord
            {
                DeliveryId = incoming.DeliveryIdHeader ?? "unknown",
                Endpoint = incoming.Endpoint,
                ReceivedAt = receivedAt,
                SignatureValid = false,
                Payload = null,
                BodyPreview = Preview(incoming.RawBody),
            });
            return new ReceiverResponse(401, new { error = "Invalid signature." });
        }

        if (!TryParseJson(incoming.RawBody, out var payload) || string.IsNullOrEmpty(incoming.DeliveryIdHeader))
        {
            return new ReceiverResponse(400, new { error = "Body must be JSON and X-Delivery-Id is required." });
        }

        // Only signed deliveries can mark an ID as seen; a forged request must not block a real one.
        var markerName = $"by-id/{incoming.DeliveryIdHeader}.json";
        var duplicate = await _blobs.BlobExistsAsync(Container, markerName);
        if (!duplicate)
        {
            var marker = JsonSerializer.Serialize(new { receivedAt }, JsonOptions);
            await _blobs.UploadTextToBlobAsync(Container, marker, "application/json", markerName);
        }

        await SaveRecordAsync(new DeliveryRecord
        {
            DeliveryId = incoming.DeliveryIdHeader,
            Endpoint = incoming.Endpoint,
            ReceivedAt = receivedAt,
            SignatureValid = true,
            Duplicate = duplicate,
            Attempt = ReadAttempt(payload),
            Payload = payload,
            BodyPreview = null,
        });

        return new ReceiverResponse(200, new { received = true, duplicate });
    }

    public async Task<IReadOnlyList<DeliveryRecord>> ListAsync(string endpoint, int? limit)
    {
        if (!string.IsNullOrEmpty(endpoint) && !EndpointPattern.IsMatch(endpoint))
        {
            return [];
        }

        var take = Math.Clamp(limit ?? DefaultLimit, 1, MaxLimit);
        var folder = string.IsNullOrEmpty(endpoint) ? "deliveries" : $"deliveries/{endpoint}";
        var blobs = await _blobs.ListBlobsAsync(Container, folder);

        // Newest first by file name (which starts with the timestamp), across endpoint folders too.
        var newest = blobs
            .Select(blob => blob.Name)
            .OrderByDescending(FileName, StringComparer.Ordinal)
            .Take(take);

        var texts = await Task.WhenAll(newest.Select(name => _blobs.DownloadTextAsync(Container, name)));
        return texts
            .Where(text => text != null)
            .Select(text => JsonSerializer.Deserialize<DeliveryRecord>(text, JsonOptions))
            .ToList();
    }

    private string FindSecret(string endpoint)
    {
        if (string.IsNullOrEmpty(endpoint) || !EndpointPattern.IsMatch(endpoint))
        {
            return null;
        }
        return _options.Value.Secrets.TryGetValue(endpoint, out var secret) && !string.IsNullOrEmpty(secret) ? secret : null;
    }

    private Task SaveRecordAsync(DeliveryRecord record)
    {
        var name = $"deliveries/{record.Endpoint}/{record.ReceivedAt}_{record.DeliveryId}.json";
        var json = JsonSerializer.Serialize(record, JsonOptions);
        return _blobs.UploadTextToBlobAsync(Container, json, "application/json", name);
    }

    // Same format as JavaScript's toISOString, so both receivers produce identical keys and records.
    private static string FormatTimestamp(DateTimeOffset value) =>
        value.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    private static string Preview(string rawBody)
    {
        var body = rawBody ?? string.Empty;
        return body.Length > PreviewLength ? body[..PreviewLength] : body;
    }

    private static bool TryParseJson(string text, out JsonElement element)
    {
        try
        {
            element = JsonSerializer.Deserialize<JsonElement>(text);
            return true;
        }
        catch (JsonException)
        {
            element = default;
            return false;
        }
    }

    private static int? ReadAttempt(JsonElement payload)
    {
        if (payload.ValueKind == JsonValueKind.Object
            && payload.TryGetProperty("attempt", out var attempt)
            && attempt.ValueKind == JsonValueKind.Number
            && attempt.TryGetInt32(out var value))
        {
            return value;
        }
        return null;
    }

    private static string FileName(string path) => path[(path.LastIndexOf('/') + 1)..];
}


