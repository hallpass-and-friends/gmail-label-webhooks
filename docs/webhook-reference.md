# Webhook reference

For the developer of a system that **receives** deliveries from Gmail Label Rules: what each request contains, how to verify it, and how to respond.

## The request

Each delivery is one HTTPS `POST` to the rule's webhook URL.

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json; charset=utf-8` |
| `X-Signature` | `sha256=` followed by the lowercase hex HMAC-SHA256 of the raw body, keyed with the shared secret |
| `X-Delivery-Id` | `<messageId>:<ruleId>`; the same value on every attempt of one delivery |
| _Rule headers_ | Any headers the rule adds, such as `X-Api-Key` or `Authorization`. They can't replace the three above. |

The body is UTF-8 JSON. The signature covers those exact bytes.

## The payload

```json
{
  "deliveryId": "18c2f4a9b7e1d203:work-order-to-jobs",
  "ruleId": "work-order-to-jobs",
  "attempt": 1,
  "sentAt": "2026-12-04T17:42:05.000Z",
  "message": {
    "id": "18c2f4a9b7e1d203",
    "threadId": "18c2f4a9b7e1d203",
    "link": "https://mail.google.com/mail/#all/18c2f4a9b7e1d203",
    "direction": "incoming",
    "from": "Dana Ruiz <dana@example.com>",
    "to": ["office@tidewater.example"],
    "subject": "Repair request: leaking water heater",
    "date": "2026-12-04T17:38:51.000Z",
    "labels": ["Work Order", "Urgent"],
    "snippet": "Hi, our water heater started leaking this morning. Address: 12 Bay St…",
    "bodyText": "Hi, our water heater started leaking this morning.\nAddress: 12 Bay St\n…",
    "attachments": [{ "name": "photo.jpg", "contentType": "image/jpeg", "size": 482113 }]
  }
}
```

| Field | Meaning |
| --- | --- |
| `deliveryId` | Same as `X-Delivery-Id`. Unique per email per rule; use it to detect repeats. |
| `ruleId` | The rule that matched, from the Rules tab |
| `attempt` | 1 on the first try, then 2, 3… on retries |
| `sentAt` | When this attempt was sent (ISO 8601, UTC). Changes on each attempt. |
| `message.id`, `message.threadId` | Gmail's IDs. Emails in one conversation share a `threadId`. |
| `message.link` | Opens the email in Gmail for someone signed in to that mailbox |
| `message.direction` | `incoming` (someone wrote in) or `outgoing` (sent from this mailbox, only when the rule includes our replies) |
| `message.from`, `message.to` | As written in the email, e.g. `Name <address>` |
| `message.date` | When the email was sent (ISO 8601, UTC) |
| `message.labels` | All labels on the email's conversation, not only the rule's |
| `message.snippet` | The start of the email, whitespace collapsed, up to 200 characters. Absent when the rule's Include body is `none`. |
| `message.bodyText` | The full plain-text body. Present only when Include body is `text`. |
| `message.attachments` | Name, type and size of each attachment. The files themselves are not sent. |

New fields may be added; ignore any you don't recognize.

## Verifying the signature

Do this before parsing the JSON, using the body exactly as received. Compare in constant time so the response time doesn't reveal how close a forged signature was.

**Node.js**

```js
import { createHmac, timingSafeEqual } from "node:crypto";

export function isValidSignature(rawBody, signatureHeader, secret) {
  const match = /^sha256=([0-9a-f]{64})$/i.exec(signatureHeader ?? "");
  if (!match) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  return timingSafeEqual(expected, Buffer.from(match[1], "hex"));
}
```

**C# (.NET 6 or later)**

```csharp
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

public static class WebhookSignature
{
	private static readonly Regex SignaturePattern = new("^sha256=([0-9a-f]{64})$", RegexOptions.IgnoreCase | RegexOptions.Compiled);

	public static bool IsValid(string rawBody, string signatureHeader, string secret)
	{
		var match = SignaturePattern.Match(signatureHeader ?? string.Empty);
		if (!match.Success)
		{
			return false;
		}
		var expected = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(rawBody));
		return CryptographicOperations.FixedTimeEquals(expected, Convert.FromHexString(match.Groups[1].Value));
	}
}
```

In ASP.NET Core, read the raw body yourself (no `[FromBody]` parameter), for example with `new StreamReader(Request.Body, Encoding.UTF8).ReadToEndAsync()`.

**Python 3.10+**

```python
import hashlib
import hmac
import re

def is_valid_signature(raw_body: bytes, signature_header: str | None, secret: str) -> bool:
    match = re.fullmatch(r"sha256=([0-9a-fA-F]{64})", signature_header or "")
    if not match:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, match.group(1).lower())
```

All three examples are checked against [`receivers/test-vectors.json`](../receivers/test-vectors.json): a fixed secret, body and expected signature, plus a tampered body that must fail. Use it in your own tests.

If your endpoint authenticates with an API key or bearer token instead, you can ignore `X-Signature`; the key arrives in a rule header.

## Responding

| Your response | What the sender does |
| --- | --- |
| Any `2xx` | Records the delivery as sent. The response body is ignored. |
| `408`, `429`, any `5xx`, a timeout or no response | Tries again after 5, 15, 60 and 240 minutes, then marks it failed and emails the mailbox owner |
| Any other `4xx` (e.g. `400`, `401`, `404`) | Marks it failed at once: the request itself is wrong, so retrying can't help |
| `3xx` | Redirects are not followed and not retried; the delivery fails at once. Use the final URL in the rule, then choose Retry failed deliveries. |

The first 200 characters of a non-2xx response body are shown to the office in the Log, so a short, plain explanation such as `Unknown customer account` helps them fix it.

Respond quickly, then do slow work (calling other APIs, generating documents) afterwards or in a queue. A slow response risks a timeout, and a timeout means the same delivery is sent again.

## Repeats and order

- **The same delivery can arrive more than once.** The sender records a delivery before sending it, so nothing is lost; if it stops after sending but before recording the result, the next run sends it again. Every attempt carries the same `X-Delivery-Id`. Store the IDs you've processed and treat a repeat as success (`200`) without doing the work twice. Don't detect repeats by hashing the body: `attempt` and `sentAt` change on each attempt.
- **Order isn't guaranteed.** Deliveries are sent in batches every 5 minutes, and retries arrive later than newer emails. Use `message.date` to order emails, and `message.threadId` to group a conversation.
- **One email can produce several deliveries**, one for each matching rule, each with its own `deliveryId` and possibly a different URL.
