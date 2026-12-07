# Installation

Setting up the script, a webhook receiver, and the demo. Allow about an hour the first time.

## Quick start: copy the template

To try the script without building anything, open the [template spreadsheet](https://docs.google.com/spreadsheets/d/1hIopFIgSW4YXhgqZGuV1oClhymp1IOitoVZ-HZYHeX8/copy) and choose **Make a copy**. The copy includes the script. Then:

1. In the copy, open **Extensions → Apps Script → Project Settings → Script properties** and add your signing secrets (step 3 below).
2. Change the webhook URLs in the Rules tab to your endpoints.
3. Choose **Webhook Rules → Run now** and approve the permission prompt, then turn on **Automatic runs**.

A copy starts with no secrets and no schedule; those are yours to set. To change the code itself, follow the full steps below.

## What you need

- **A Google account for the mailbox the script will read.** For a demo or a trial, use a dedicated test account, not a personal or production mailbox.
- **Node.js 22** and Git.
- For the hosted receiver: a **Netlify** account. For the optional .NET receiver: the .NET 10 SDK.

## 1. The spreadsheet and its script project

1. In the mailbox account, turn on the Apps Script API at [script.google.com/home/usersettings](https://script.google.com/home/usersettings). The command-line tool needs it.
2. Create a Google Sheet, for example `Gmail Label Rules`.
3. Open **Extensions → Apps Script**. Click the project title (top left) and give it a name; that name is shown on the permission prompt. Then open **Project Settings** and copy the **Script ID**.

## 2. Build and push the script

```bash
git clone https://github.com/hallpass-and-friends/gmail-label-webhooks.git
cd gmail-label-webhooks
npm ci
npx clasp login
```

`npm ci` installs the exact versions in `package-lock.json`, which is what you want for a fresh clone. (`npm install` also works, but may update the lockfile.)

`clasp login` opens a browser: sign in with the mailbox account and allow all requested permissions. They cover pushing code, reading logs and enabling APIs.

Copy `.clasp.example.json` to `.clasp.json` and paste the Script ID into it. `.clasp.json` is git-ignored.

```bash
npm run push
```

This type-checks, runs the tests, builds `dist/` and pushes it with clasp. Reload the spreadsheet: a **Webhook Rules** menu appears.

### Optional: publish your own "Make a copy" template

A template is a second spreadsheet whose copies start clean: sample rules switched off, empty Deliveries and Log tabs, no Script properties and no triggers. It has its own script project, so code changes have to be pushed to it as well.

1. Make a copy of your spreadsheet, rename its script project, delete every Script property and clear the Deliveries and Log tabs. Paste `samples/rules.tsv` into Rules with every **Enabled** box unticked.
2. Copy `.clasp.template.example.json` to `.clasp.template.json` and paste the template's Script ID into it. `.clasp.template.json` is git-ignored.
3. Push to it:

   ```bash
   npm run push:template
   ```

4. Share the template as **Anyone with the link → Viewer**, and publish its URL with `/edit…` replaced by `/copy`.

The template's project file lives in the repo root, not in a folder of its own, because clasp refuses to push files from outside the project file's folder.

## 3. Prepare the spreadsheet

1. Choose **Webhook Rules → Set up sheet**. It creates the **Rules**, **Deliveries** and **Log** tabs with their headers, checkboxes and dropdowns. It is safe to run again; it only adds what is missing.
2. Add the signing secrets. Every delivery is signed with a secret shared with the endpoint that receives it: the script sends an `X-Signature` header (HMAC-SHA256 of the body), and the endpoint recomputes it to prove the request came from this script and wasn't changed. Each rule names its secret in the **Secret name** column; the value lives in the script editor under **Project Settings → Script properties**, never in the Sheet.
   - Add one property per secret name your rules use, for example `JOBS_SECRET`.
   - Use a long random value: **at least 32 characters**; we recommend 32 random bytes written as 64 hex characters (command below). The Netlify receiver refuses shorter secrets.
   - The value must be the same one the receiving endpoint verifies with (step 4, or the endpoint's own documentation).
3. Optional: add `NOTIFY_EMAIL` to send failure emails to someone other than the account running the script.

To create a secret (PowerShell):

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLower()
```

**Endpoints that authenticate differently.** Many services don't check a signature; they expect an API key or a bearer token. Those still work: an endpoint that doesn't use the signature header simply ignores it, and the key goes in the rule's **Headers (JSON)** column. Keep the key itself out of the Sheet by naming a Script property in double braces, for example `{"X-Api-Key": "{{CRM_API_KEY}}"}` or `{"Authorization": "Bearer {{CRM_TOKEN}}"}`, and adding `CRM_API_KEY` (or `CRM_TOKEN`) to Script properties. The value is filled in only when a delivery is sent. **Check rules** lists any property a rule refers to that isn't set. Every rule still needs a Secret name too: each request is always signed. Whoever builds the receiving side will want the [webhook reference](docs/webhook-reference.md).

## 4. Optional: the webhook receiver (Netlify)

You don't need this receiver. Rules can point at any HTTPS endpoint that accepts a JSON POST: your own API, a CRM or job system's webhook, or a "catch hook" in n8n, Make or Zapier. Use the receiver to try the script end to end, to run the demo board, or to run installation checks for clients.

Netlify deploys from a Git repository you own, so first put your copy of this repository under your own account: fork it on GitHub, or create an empty repository and point your clone at it:

```bash
git remote set-url origin https://github.com/<your-github-account>/gmail-label-webhooks.git
git push -u origin main
```

1. In Netlify, add a new project from your repository with **Base directory** `receivers/netlify` and no build command; `netlify.toml` supplies the rest.
2. Under **Environment variables**, add:
   - `ADMIN_TOKEN`: a secret created as above. It protects the endpoint admin API.
   - `SLACK_WEBHOOK_URL` (optional): a Slack incoming-webhook URL. Urgent alerts to public alert endpoints are then also posted to Slack.
3. Redeploy so the functions read the variables.
4. Register endpoints with the admin script:

```powershell
$env:RECEIVER_URL = "https://<site>.netlify.app"
$env:ADMIN_TOKEN = "<the ADMIN_TOKEN value>"

# The public demo endpoints, using the secrets from your Script Properties
node receivers/scripts/endpoints.mjs create jobs  --kind job         --public --label "Tidewater jobs"   --secret <JOBS_SECRET>
node receivers/scripts/endpoints.mjs create slack --kind alert       --public --label "Tidewater alerts" --secret <SLACK_SECRET>
node receivers/scripts/endpoints.mjs create books --kind bookkeeping --public --label "Tidewater books"  --secret <BOOKS_SECRET>
```

Leave out `--secret` and the receiver generates one; `create` prints it once.

5. Check the receiver:

```powershell
$env:WEBHOOK_TEST_SECRET = "<JOBS_SECRET>"
node receivers/scripts/send-test.mjs https://<site>.netlify.app jobs
```

Six PASS lines means the receiver verifies signatures, flags duplicates and rejects tampered or unsigned requests.

## 5. Rules and a first delivery

1. Open `samples/rules.tsv` in a text editor, copy everything, and paste it into the Rules tab at cell **A2**. Replace `YOUR-SITE` in the webhook URLs with your Netlify site (or use your own endpoints). The `estimate-to-crm` rule is switched off on purpose: it shows how **Check rules** reports Script properties that aren't set. To see how it reports mistakes, paste `samples/rules-with-errors.tsv` instead, then delete its last three rows.
2. In Gmail, create the labels the rules use: **Work Order**, **Urgent**, **Invoice**, **Receipt** and **Estimate Request**. For `receipt-to-books`, also create the Gmail filter described at the top of `samples/demo-emails.md`, which labels order receipts as they arrive.
3. From another account, send the mailbox an email and apply a label. `samples/demo-emails.md` has a ready-made set that exercises every rule and the whole dispatch board.
4. Choose **Webhook Rules → Run now** and approve the permission prompt. Run it again: the summary should show the new delivery as sent, and the Deliveries and Log tabs show it (and, with the receiver, the dispatch board).
5. Turn on **Webhook Rules → Automatic runs → Turn on (every 5 minutes)**.

## 6. Optional: the .NET receiver

The same contract in ASP.NET Core with Azure Blob Storage; endpoints and secrets come from configuration rather than a registry. See [receivers/dotnet/README.md](receivers/dotnet/README.md). The base URL for `send-test.mjs` is `https://<api>/api/webhooks`.

## Installation check for a client

When installing for a client, give them a private endpoint to test against before their real systems are connected:

```powershell
node receivers/scripts/endpoints.mjs create acme-check --label "Acme Plumbing"
```

It prints a hook URL, a signing secret, a view page and a view key, and expires in 14 days (`--days` to change).

1. The client adds the secret to their Script Properties and points a test rule at the hook URL.
2. They label a test email and choose **Run now**. The Deliveries tab shows **sent**.
3. On the view page, with the view key, they see what arrived, including the full payload of each delivery.

The view key is read-only and safe to email; the signing secret only goes in Script Properties. A lost view key can be replaced with `endpoints.mjs rotate-key <name>` without changing the secret. Tell the client to label test emails only: their content passes through your receiver until the endpoint expires and its data is deleted.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| The permission prompt shows "Unnamed project" | Name the project in the script editor. The new name appears the next time permissions are requested. |
| The permission prompt appears again | A new feature needed a new permission (for example sending the failure email). Approve it once. |
| Summary says "label not found" | No Gmail label has the rule's name. Create it or fix the Label column. |
| A delivery failed with `HTTP 404` | The endpoint name in the URL is wrong or not registered. Fix the rule, then **Retry failed deliveries**. |
| A delivery failed with `HTTP 401` | The Script Property's secret doesn't match the endpoint's. Fix it, then **Retry failed deliveries**. |
| A rule change didn't affect an email already handled | Each email is delivered once per rule. Use **Retry failed deliveries** for failures; to resend a delivery that succeeded, an administrator can delete its row in the Deliveries tab (it is sent again on the next run if the email is under 48 hours old). |
| clasp says `srcDir "../dist" escapes project root` | A project file in a subfolder can't push `dist/`. Keep `.clasp.template.json` in the repo root with `"rootDir": "dist"`, and push with `clasp -P .clasp.template.json push`. |
| `send-test.mjs` fails with "self-signed certificate" against a local .NET API | Run the API on its Kestrel profile, not IIS Express, and point Node at the development certificate; see [receivers/README.md](receivers/README.md). |
