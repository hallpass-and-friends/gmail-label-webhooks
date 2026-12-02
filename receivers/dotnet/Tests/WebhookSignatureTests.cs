using System.Text.Json;
using Hallpass.Webhooks;
using Xunit;

namespace Hallpass.Webhooks.Tests;

// Uses the same test-vectors.json as the TypeScript receiver and the Apps Script signer.
public class WebhookSignatureTests
{
	private static readonly TestVectors Vectors = TestVectors.Load();

	[Fact]
	public void AcceptsTheExpectedSignature()
	{
		Assert.True(WebhookSignature.Verify(Vectors.Body, Vectors.Signature, Vectors.Secret));
	}

	[Fact]
	public void AcceptsUppercaseHex()
	{
		var upper = "sha256=" + Vectors.Signature["sha256=".Length..].ToUpperInvariant();
		Assert.True(WebhookSignature.Verify(Vectors.Body, upper, Vectors.Secret));
	}

	[Fact]
	public void RejectsATamperedBody()
	{
		Assert.False(WebhookSignature.Verify(Vectors.TamperedBody, Vectors.Signature, Vectors.Secret));
	}

	[Fact]
	public void RejectsTheWrongSecret()
	{
		Assert.False(WebhookSignature.Verify(Vectors.Body, Vectors.Signature, "another-secret"));
	}

	[Theory]
	[InlineData(null)]
	[InlineData("")]
	[InlineData("ca9e7636cd6edd3592ed1f722cc04ed9e8397d66a4021ffe07e7f8131c268d6c")]
	[InlineData("sha256=ca9e7636")]
	[InlineData("sha256=zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz")]
	public void RejectsMalformedHeaders(string header)
	{
		Assert.False(WebhookSignature.Verify(Vectors.Body, header, Vectors.Secret));
	}

	private sealed record TestVectors(string Secret, string Body, string Signature, string TamperedBody)
	{
		// test-vectors.json is linked into the test project and copied to the output folder.
		public static TestVectors Load() =>
			JsonSerializer.Deserialize<TestVectors>(
				File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "test-vectors.json")),
				new JsonSerializerOptions(JsonSerializerDefaults.Web));
	}
}
