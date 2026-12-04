// Manages receiver endpoints through the admin API.
// Needs RECEIVER_URL (e.g. https://<site>.netlify.app) and ADMIN_TOKEN in the environment.
//
//   node receivers/scripts/endpoints.mjs list
//   node receivers/scripts/endpoints.mjs create <name> [--label "Acme Plumbing"] [--kind job|alert|bookkeeping|generic]
//                                              [--public] [--days 14] [--secret <existing secret>]
//   node receivers/scripts/endpoints.mjs delete <name>
const { RECEIVER_URL, ADMIN_TOKEN } = process.env;
const [command, name, ...options] = process.argv.slice(2);

if (!RECEIVER_URL || !ADMIN_TOKEN || !["list", "create", "delete"].includes(command) || (command !== "list" && !name)) {
  //identify the error
  if (!RECEIVER_URL) { console.error("Missing RECEIVER_URL environmental variable"); }
  else if (!ADMIN_TOKEN) { console.error("Missing ADMIN_TOKEN environmental variable"); }
  else if (!["list", "create", "delete"].includes(command)) { console.error(`Unknown command "${command}"`); }
  else if (command !== "list" && !name) { console.error(`The command "${command}" requires the <name> parameter`)}
  
  console.error("Usage: RECEIVER_URL=… ADMIN_TOKEN=… node endpoints.mjs list | create <name> [options] | delete <name>");
  process.exit(1);
}

const baseUrl = RECEIVER_URL.replace(/\/+$/, "");
const response = await send();
const body = await response.json();

if (!response.ok) {
  console.error(`${response.status}: ${body.error ?? JSON.stringify(body)}`);
  process.exit(1);
}

if (command === "create") {
  printCreated(body);
} else {
  console.log(JSON.stringify(body, null, 2));
}

function send() {
  const headers = { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" };
  if (command === "list") {
    return fetch(`${baseUrl}/admin/endpoints`, { headers });
  }
  if (command === "delete") {
    return fetch(`${baseUrl}/admin/endpoints/${name}`, { method: "DELETE", headers });
  }
  return fetch(`${baseUrl}/admin/endpoints`, { method: "POST", headers, body: JSON.stringify(createBody()) });
}

function createBody() {
  const body = { name, visibility: options.includes("--public") ? "public" : "private" };
  const label = option("--label");
  const kind = option("--kind");
  const days = option("--days");
  const secret = option("--secret");
  if (label) {
    body.label = label;
  }
  if (kind) {
    body.kind = kind;
  }
  if (days) {
    body.expiresInDays = Number(days);
  }
  if (secret) {
    body.secret = secret;
  }
  return body;
}

function option(flag) {
  const position = options.indexOf(flag);
  return position === -1 ? undefined : options[position + 1];
}

// The secret and view key are shown once, here; the receiver never returns them again.
function printCreated(created) {
  console.log(`Endpoint created: ${created.name}`);
  console.log(`  Hook URL:     ${created.hookUrl}`);
  console.log(`  Secret:       ${created.secret}   (goes in the client's Script Properties)`);
  if (created.viewKey) {
    console.log(`  View page:    ${created.viewUrl}`);
    console.log(`  View key:     ${created.viewKey}   (read-only; safe to send to the client)`);
  }
  console.log(`  Expires:      ${created.expiresAt ?? "never"}`);
}
