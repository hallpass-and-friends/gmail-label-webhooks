// Diagnoses "self-signed certificate" errors against a local HTTPS server.
// Usage: node receivers/scripts/check-cert.mjs <https://localhost:port> [path-to-exported.pem]
import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { connect } from "node:tls";

const [url, pemPath = process.env.NODE_EXTRA_CA_CERTS] = process.argv.slice(2);
const { hostname, port } = new URL(url);

// Connect without verifying, only to see which certificate the server actually presents.
const socket = connect({ host: hostname, port: Number(port || 443), servername: hostname, rejectUnauthorized: false }, () => {
  const served = socket.getPeerX509Certificate();
  socket.end();
  console.log("Server presents:");
  console.log(`  subject:     ${served.subject.replace(/\n/g, ", ")}`);
  console.log(`  issuer:      ${served.issuer.replace(/\n/g, ", ")}`);
  console.log(`  valid to:    ${served.validTo}`);
  console.log(`  fingerprint: ${served.fingerprint256}`);

  if (!pemPath) {
    console.log("\nNo PEM path given and NODE_EXTRA_CA_CERTS is not set.");
    return;
  }
  const exported = new X509Certificate(readFileSync(pemPath));
  console.log(`\nExported file (${pemPath}):`);
  console.log(`  fingerprint: ${exported.fingerprint256}`);
  console.log(exported.fingerprint256 === served.fingerprint256
    ? "\nMATCH: the exported certificate is the one the server uses."
    : "\nDIFFERENT: the server is using another certificate than the one you exported.");
});
socket.on("error", (error) => console.error(`Connection failed: ${error.message}`));
