using System.Text.Json;

namespace Hallpass.Webhooks;

// Same shape and camelCase JSON as the TypeScript IDeliveryRecord.
public sealed class DeliveryRecord
{
	public string DeliveryId { get; init; }
	public string Endpoint { get; init; }
	public string ReceivedAt { get; init; }
	public bool SignatureValid { get; init; }
	public bool Duplicate { get; init; }
	public int? Attempt { get; init; }
	public JsonElement? Payload { get; init; }

	// Only for rejected deliveries: the start of the body, since it was never parsed.
	public string BodyPreview { get; init; }
}

public sealed record IncomingDelivery(string Endpoint, string RawBody, string SignatureHeader, string DeliveryIdHeader);

public sealed record ReceiverResponse(int Status, object Body);
