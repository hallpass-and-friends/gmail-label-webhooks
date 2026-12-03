using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Hallpass.Webhooks;

[ApiController]
[Route("api/webhooks")]
// The HMAC signature is the authentication for these routes; any API-wide auth policy must not apply.
[AllowAnonymous]
public sealed class WebhooksController : ControllerBase
{
	private readonly IWebhookReceiverService _receiver;

	public WebhooksController(IWebhookReceiverService receiver)
	{
		_receiver = receiver;
	}

	[HttpPost("hooks/{endpoint}")]
	public async Task<IActionResult> Receive(string endpoint, CancellationToken cancellationToken)
	{
		// Read the raw body ourselves (no [FromBody]): the signature covers the exact bytes sent.
		using var reader = new StreamReader(Request.Body, Encoding.UTF8);
		var rawBody = await reader.ReadToEndAsync(cancellationToken);

		var result = await _receiver.ReceiveAsync(new IncomingDelivery(
			endpoint,
			rawBody,
			Request.Headers["X-Signature"].FirstOrDefault(),
			Request.Headers["X-Delivery-Id"].FirstOrDefault()));

		return StatusCode(result.Status, result.Body);
	}

	[HttpGet("deliveries")]
	public async Task<IActionResult> List([FromQuery] string endpoint, [FromQuery] int? limit)
	{
		return Ok(await _receiver.ListAsync(endpoint, limit));
	}
}
