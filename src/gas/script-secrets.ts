// Secrets live in Script Properties (Project Settings → Script properties), never in the Sheet or the repo.
export function getSecret(name: string): string | null {
  const value = PropertiesService.getScriptProperties().getProperty(name);
  return value && value.trim() !== "" ? value : null;
}
