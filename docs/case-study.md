# Case study: Tidewater Home Services

A Gmail label now triggers the whole hand-off that used to mean opening another application and entering the email's details in the right place, in the right format. When the office manager labels an email, or a Gmail filter labels it for her, a signed copy reaches the right system within five minutes. Her mail never passes through a third-party service.

_Tidewater Home Services is a fictional client. The system, its code and its [live demo](https://<site>.netlify.app) are real; this describes what was built and measured, not results claimed for a business that doesn't exist._

## The problem

Tidewater's shared inbox is a work queue with two kinds of email:

- **Email that needs judgment.** Is this a repair request? Is it urgent? The office manager already decides by applying a label.
- **Email that only needs processing.** Supplier receipts and invoices have to reach the bookkeeper, but nobody needs to read them.

Both ended the same way: open the email, switch applications, and re-type it. The brief was to keep the part she does well and remove the part that doesn't need her.

## The approach

- **Mail stays in Google.** The script runs inside the client's own account, from a Sheet the client owns. No outside service holds a token to the mailbox, and an email leaves only for a URL written in the Sheet, carrying only the parts its rule allows.
- **One consistent input source.** Every email leaves as a signed JSON payload with a stable delivery ID. Webhooks are the transport, and nearly everything can receive one, so a new destination is a new row, not new code.

Alternatives considered (Zapier or Make, direct API calls from the script, forwarding services, a shared-inbox product, a hosted Gmail API service) each lost on mailbox access, per-task cost, or setup weight. A client who already uses Zapier can still point one rule at a Zapier hook.

## Tradeoffs we chose

- **Each destination needs a small handler.** Receivers verify, store and skip duplicates, then hand off to a handler that does one job. The demo's dispatch board and Slack alerts are two of them.
- **Delivery is scheduled, not instant.** Runs every five minutes keep everything inside Google with nothing to host on the sending side. Real-time delivery belongs to a Gmail API version.

## What was delivered

- Rules in a Google Sheet, with **Check rules** and **Test selected rule** so the office can change and verify them herself
- Signed, retried, logged deliveries that are recorded before they are sent, so a crash can't lose one
- Gmail filters for routine email, with **Mark read** and **Archive** after a successful delivery, never before
- Two receivers with one contract, in Netlify Functions (TypeScript) and ASP.NET Core (.NET 10), passing the same test vectors
- A "Make a copy" template, an [office manager guide](office-manager-guide.md), a [webhook reference](webhook-reference.md) and per-client installation checks

| By the numbers | |
| --- | --- |
| Automated tests | 134 Apps Script, 59 Netlify, 9 .NET |
| Label to destination | Within one 5-minute run; seconds with Run now |
| Build time | 2 working days for the core build |

## What's next

- **Track this thread:** a .NET handler that builds a timeline of a labeled conversation and summarizes it on demand, on the same delivery stream.
- **Real-time delivery** with the Gmail API and push notifications.
