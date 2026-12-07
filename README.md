# Gmail Label Rules → Webhooks

Label an email in Gmail and the right system hears about it: a work order in the job system, an alert in Slack, a copy for the bookkeeper. Rules live in a Google Sheet the office can edit, deliveries are signed and retried, and every outcome is logged, all without a monthly subscription to an automation tool.

Built for a fictional client, **Tidewater Home Services**, a 14-person home repair company whose office manager spent her mornings in a shared inbox. Some email needs her judgment (is this a work order? is it urgent?); much of it only needs to end up somewhere else, such as supplier receipts for the bookkeeper. She labels the first kind by hand, Gmail filters label the second, and both reach the right system without being re-typed.

**Live demo:** [Tidewater dispatch board](https://hallpass-gmail-label-webhooks.netlify.app) — emails labeled in a demo mailbox appear here as work orders, urgent alerts and bookkeeping copies. **Video:** _(coming)_.

**Case study:** [why it's built this way](docs/case-study.md): mail stays in Google, one signed input for every destination.

## How it works

```mermaid
flowchart LR
  A[Office or a Gmail filter<br/>labels an email] --> B[Apps Script runs every 5 minutes]
  R[(Rules tab<br/>in Google Sheets)] --> B
  B -->|signed HTTPS POST| C[Webhook receiver]
  B --> D[(Deliveries and Log tabs)]
  B -.->|deliveries that failed| E[Summary email]
  C --> F[Dispatch board]
  C --> G[Slack]
  C --> H[Any system with a webhook]
```

1. A rule names a Gmail label and, optionally, conditions: sender, subject pattern, body text, attachment, age.
2. Every 5 minutes the script checks labeled messages from the last 48 hours. Each message is matched against each rule on its own, so a customer's reply in a labeled thread is handled too.
3. A match becomes a delivery: a JSON payload POSTed to the rule's webhook URL, signed with HMAC-SHA256 so the receiver can prove it came from this script and was not altered.
4. The Deliveries tab records each delivery; the Log tab records each event (sent, retry scheduled, failed, requeued) with a link back to the email.

Connecting another system? The [webhook reference](docs/webhook-reference.md) describes every header and payload field, how to verify the signature (Node, C#, Python), and how responses are treated.

## For the office manager

Everything is in the spreadsheet's **Webhook Rules** menu:

| Menu item | What it does |
| --- | --- |
| Run now | Sends anything due right away instead of waiting for the next 5-minute run |
| Retry failed deliveries | After fixing a rule, sends its failed deliveries again |
| Check rules | Lists every problem in the Rules tab, by row, in plain words |
| Test selected rule | Shows what the selected rule would do with the newest emails under its label, and why each one does or doesn't match. Nothing is sent. |
| Automatic runs | Turns the 5-minute schedule on or off |
| Set up sheet | Adds any missing columns and checkboxes; safe to run again |

When a delivery fails for good, one email lists what failed and what to do next. See the [office manager guide](docs/office-manager-guide.md) _(coming)_.

## Design decisions

- **Rules in a Sheet, not in code.** The people who know the workflow can change it. Columns are found by header, so they can be reordered; a missing or repeated column is reported, never guessed.
- **One delivery per message per rule.** The delivery ID is `messageId:ruleId`. Matching is per message because Gmail labels whole threads.
- **At-least-once delivery with an idempotency key.** New deliveries are written to the Deliveries tab before anything is sent, so a crash can't lose one. If the script stops after a request goes out but before the tab is updated, the next run sends it again with the same `X-Delivery-Id`, and the receiver flags it as a duplicate. Processing is effectively once; the transport itself is not literally exactly-once, and doesn't claim to be.
- **Signed, raw-body verification.** The body is serialized once, signed as UTF-8 bytes, and sent as those same bytes. Receivers verify against the raw body before parsing JSON, with a constant-time comparison. A rule's own headers can never replace the signature headers.
- **Retries that fit the schedule.** Network errors, 5xx, 408 and 429 retry after 5, 15, 60 and 240 minutes, then fail. Redirects (3xx) and other 4xx responses (a moved URL, a wrong secret, an unknown endpoint) fail at once, since retrying can't fix them. Redirects aren't followed, so a signed request only ever goes to the URL in the rule.
- **Email that only needs processing never needs reading.** A Gmail filter applies the label, and the rule's after-success actions mark the email read, label it and archive the thread. Archiving waits until delivery succeeds, and skips a thread that has a newer message, because Gmail archives whole conversations.
- **The office's own replies are ignored** unless a rule ticks **Include our replies**. Each payload carries `direction: "incoming" | "outgoing"`, so a receiving workflow can tell "a customer wrote in" from "we answered".
- **No credentials in the Sheet.** Signing secrets live in Script properties, and a header value can name one, as in `{"X-Api-Key": "{{CRM_API_KEY}}"}`, filled in only at send time. A missing property is reported by **Check rules** and stops the delivery rather than sending an empty key.
- **Outside text is never a formula.** Error text from a receiver and email subjects written to the Sheet are stored as plain text, so a response like `=IMPORTDATA(…)` can't run.
- **One run at a time.** A script lock prevents overlapping runs; each run stops after 4½ minutes to stay inside Apps Script's 6-minute limit and leaves the rest for the next run.

## Repository layout

| Path | Contents |
| --- | --- |
| `src/core/` | Pure TypeScript: rule parsing, matching, payloads, signatures, delivery state, Log entries, retention. No Apps Script calls, fully unit tested. |
| `src/gas/` | Apps Script adapters: Gmail, Sheets, HTTP, triggers, menu |
| `src/main.ts` | Entry points only, turned into top-level Apps Script functions at build time |
| `receivers/` | Two webhook receivers with one contract: Netlify Functions (TypeScript, also the demo board and installation checks) and ASP.NET Core (.NET 10). See [receivers/README.md](receivers/README.md). |
| `docs/` | The [office manager guide](docs/office-manager-guide.md) and the [webhook reference](docs/webhook-reference.md) for receiving systems |
| `samples/` | The demo's rules (`rules.tsv`), the same with deliberate mistakes for **Check rules** (`rules-with-errors.tsv`), and the demo emails (`demo-emails.md`) |

## Testing

- Jest suites for the Apps Script logic (`npm test`) and for the Netlify receiver (`npm test` in `receivers/netlify`), plus xUnit tests for the .NET signature check.
- `receivers/test-vectors.json` holds one secret, body and expected signature. The sender and both receivers are tested against it, so all three agree byte for byte.
- `receivers/scripts/send-test.mjs` runs the contract cases against a deployed receiver: valid, duplicate, tampered, missing signature, signed non-JSON, unknown endpoint.
- CI type-checks, tests and builds both TypeScript projects on every push.

## Known limits

- **Polling, not push:** a labeled email is sent within one 5-minute run. Real-time delivery would use the Gmail API with Pub/Sub.
- **Apps Script quotas** for Gmail reads, URL fetches and trigger runtime are lower on consumer Gmail than on Google Workspace. See Google's [current quotas](https://developers.google.com/apps-script/guides/services/quotas).
- **Subject patterns are regular expressions** written by Sheet editors. A badly written pattern could be slow; only people who can edit the Sheet can write rules, and the run's time limit caps the effect.
- **Attachments are listed, not sent.** Saving them to Drive and sending links is a natural next step.

## Install

Copy the [template spreadsheet](https://docs.google.com/spreadsheets/d/1hIopFIgSW4YXhgqZGuV1oClhymp1IOitoVZ-HZYHeX8/copy) to try it, or see [INSTALLATION.md](INSTALLATION.md) for the full setup.

---

Built by [Hallpass and Friends](https://hallpassandfriends.com) as a portfolio project. Tidewater Home Services is fictional.
