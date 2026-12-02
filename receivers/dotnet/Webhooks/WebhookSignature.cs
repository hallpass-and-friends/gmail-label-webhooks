using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Hallpass.Webhooks;

public static partial class WebhookSignature
{
	[GeneratedRegex("^sha256=([0-9a-f]{64})$", RegexOptions.IgnoreCase)]
	private static partial Regex SignaturePattern();

	// True only when the header is "sha256=<hex>" and matches the HMAC of the exact raw body.
	public static bool Verify(string rawBody, string signatureHeader, string secret)
	{
		var match = SignaturePattern().Match(signatureHeader ?? string.Empty);
		if (!match.Success)
		{
			return false;
		}

		var expected = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(rawBody ?? string.Empty));
		var received = Convert.FromHexString(match.Groups[1].Value);

		// Constant-time compare, so response timing can't reveal how much of a guess was right.
		return CryptographicOperations.FixedTimeEquals(expected, received);
	}
}
