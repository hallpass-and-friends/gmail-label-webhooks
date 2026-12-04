import { formatSignature, type IAttemptOutcome, type IWebhookRequest } from "../core";

const errorPreviewLength = 200;

export function signBody(body: string, secret: string): string {
  return formatSignature(Utilities.computeHmacSha256Signature(body, secret, Utilities.Charset.UTF_8));
}

// Sends all requests in parallel. If fetchAll throws (a DNS or connection failure fails the whole batch),
// falls back to one request at a time so one bad URL can't block the others.
export function sendAll(requests: readonly IWebhookRequest[]): IAttemptOutcome[] {
  if (requests.length === 0) {
    return [];
  }
  const options = requests.map(toFetchOptions);
  try {
    return UrlFetchApp.fetchAll(options).map(toOutcome);
  } catch {
    return options.map(sendOne);
  }
}

function sendOne(request: GoogleAppsScript.URL_Fetch.URLFetchRequest): IAttemptOutcome {
  try {
    return toOutcome(UrlFetchApp.fetch(request.url, request));
  } catch (error) {
    return { statusCode: null, error: error instanceof Error ? error.message : String(error) };
  }
}

function toFetchOptions(request: IWebhookRequest): GoogleAppsScript.URL_Fetch.URLFetchRequest {
  return {
    url: request.url,
    method: "post",
    contentType: request.contentType,
    headers: request.headers,
    // Sent as UTF-8 bytes, the same bytes the signature was computed over.
    payload: Utilities.newBlob("").setDataFromString(request.body, "UTF-8").getBytes(),
    // Non-2xx responses come back as responses (with their status), not exceptions.
    muteHttpExceptions: true,
    followRedirects: false,
  };
}

function toOutcome(response: GoogleAppsScript.URL_Fetch.HTTPResponse): IAttemptOutcome {
  const statusCode = response.getResponseCode();
  if (statusCode >= 200 && statusCode < 300) {
    return { statusCode, error: null };
  }
  return { statusCode, error: `HTTP ${statusCode}: ${response.getContentText().slice(0, errorPreviewLength)}` };
}
