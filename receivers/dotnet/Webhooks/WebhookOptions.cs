namespace Hallpass.Webhooks;

// Bound from the "Webhooks" configuration section; secrets come from user secrets or app settings, never the repo.
public sealed class WebhookOptions
{
	public const string SectionName = "Webhooks";

	public Dictionary<string, string> Secrets { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}
