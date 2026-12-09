// Sends the contract's test cases to a deployed receiver and checks each status code.
// Usage: WEBHOOK_TEST_SECRET=<secret for the endpoint> node receivers/scripts/send-test.mjs <baseUrl> <endpoint>
// Example base URLs: https://<site>.netlify.app   https://<your-api>/api/webhooks
// For a private (client check) endpoint on Netlify, also set WEBHOOK_VIEW_KEY to list its deliveries.
import { createHmac, randomUUID } from "node:crypto";

// The endpoint is required: it names which configured secret and URL you are testing (e.g. jobs).
const [baseUrl, endpoint] = process.argv.slice(2);
const secret = process.env.WEBHOOK_TEST_SECRET;

if (!baseUrl || !endpoint || !secret) {
  console.error("Usage: WEBHOOK_TEST_SECRET=<secret> node send-test.mjs <baseUrl> <endpoint>");
  process.exit(1);
}

const deliveryId = `test-${randomUUID()}:send-test`;
const body = JSON.stringify({
  deliveryId,
  ruleId: "send-test",
  attempt: 1,
  sentAt: new Date().toISOString(),
  message: { id: "test", subject: "Repair request: leaking water heater" },
});

const cases = [
  { name: "valid delivery", expected: 200, path: endpoint, body, signature: sign(body), id: deliveryId },
  { name: "same delivery again (duplicate)", expected: 200, path: endpoint, body, signature: sign(body), id: deliveryId },
  { name: "tampered body", expected: 401, path: endpoint, body: body.replace("leaking", "flooding"), signature: sign(body), id: deliveryId },
  { name: "missing signature", expected: 401, path: endpoint, body, signature: null, id: deliveryId },
  { name: "signed, but not JSON", expected: 400, path: endpoint, body: "not json", signature: sign("not json"), id: deliveryId },
  { name: "unknown endpoint", expected: 404, path: "no-such-endpoint", body, signature: sign(body), id: deliveryId },
];

let failures = 0;
for (const testCase of cases) {
  const response = await send(testCase);
  const text = await response.text();
  const passed = response.status === testCase.expected;
  failures += passed ? 0 : 1;
  console.log(`${passed ? "PASS" : "FAIL"}  ${testCase.name}: ${response.status} (expected ${testCase.expected}) ${text}`);
}

const viewKey = process.env.WEBHOOK_VIEW_KEY;
const listing = viewKey
  ? await fetch(`${trimSlash(baseUrl)}/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, key: viewKey }),
    })
  : await fetch(`${trimSlash(baseUrl)}/deliveries?endpoint=${endpoint}&limit=5`);
if (!listing.ok) {
  // The .NET receiver lists deliveries only to admins (or per API key), so this step is skipped there.
  console.log(`\nListing skipped: ${viewKey ? "POST /view" : "GET /deliveries"} answered ${listing.status}.`);
} else {
  const listed = await listing.json();
  console.log(`\n${viewKey ? "POST /view" : "GET /deliveries"} → ${listing.status}`);
  console.log(JSON.stringify(viewKey ? listed.deliveries?.slice(0, 5) : listed, null, 2));
}

process.exit(failures === 0 ? 0 : 1);

function sign(text) {
  return `sha256=${createHmac("sha256", secret).update(text, "utf8").digest("hex")}`;
}

function send({ path, body: requestBody, signature, id }) {
  const headers = { "Content-Type": "application/json", "X-Delivery-Id": id };
  if (signature) {
    headers["X-Signature"] = signature;
  }
  return fetch(`${trimSlash(baseUrl)}/hooks/${path}`, { method: "POST", headers, body: requestBody });
}

function trimSlash(url) {
  return url.replace(/\/+$/, "");
}
