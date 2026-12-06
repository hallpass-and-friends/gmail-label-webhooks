# Office manager guide

When you put a label on an email in Gmail, the spreadsheet sends it to the right place for you: work orders to the job system, urgent calls to Slack, invoices to the bookkeeper. You decide what goes where in the **Rules** tab. Everything else happens on its own, every 5 minutes.

![The Webhook Rules menu](images/menu.png)

## Your three tabs

| Tab | What it's for | Do you edit it? |
| --- | --- | --- |
| **Rules** | One row per rule: which label, which emails, where they go | Yes |
| **Deliveries** | One row per email per rule, showing whether it was sent | No, the script keeps it |
| **Log** | A history of everything that happened, with a link to each email | No, the script keeps it |

## Every day

Label emails in Gmail the way you already do. That's all. Within 5 minutes, each labeled email is sent wherever its rules say.

## Let Gmail label the routine ones

Some email needs your judgment: is this a work order, is it urgent? Some only needs to be passed along: supplier receipts, shipping notices, statements. For those, let a Gmail filter apply the label as the email arrives, and let the rule tidy up after it's sent.

1. In Gmail, open **Settings → See all settings → Filters and Blocked Addresses → Create a new filter**.
2. Describe the emails, for example **From** `orders@supplier.com` or **Subject** `Order receipt`, then choose **Create filter**.
3. Tick **Apply the label** and pick the label your rule watches. Leave **Skip the Inbox** unticked.
4. In the rule's row, tick **Mark read** and **Archive**.

Each receipt is now sent, marked read and moved out of the inbox without you opening it. If one can't be sent, it stays in your inbox and you get an email about it, so nothing disappears unhandled.

To check on an email, find it in the **Log** tab; the Email column links straight to it in Gmail.

## Add a rule

1. On a new row in the **Rules** tab, give the rule a **Rule ID**: a short name with lowercase letters and dashes, such as `estimates-to-crm`. Never reuse or change an ID once the rule has sent something.
2. Enter the Gmail **Label** it watches, exactly as it appears in Gmail.
3. Enter the **Webhook URL** and **Secret name** you were given for the system receiving these emails.
4. Optional: narrow it down with **From contains**, **Subject regex**, **Body contains**, **Has attachment** or **Within hours** (below). Leave them blank to send every email with that label.
5. Choose **Webhook Rules → Check rules**, fix anything it lists, then select the row and choose **Test selected rule** (next section). When you're happy, tick **Enabled**.

![A rule row](images/rule-row.png)

### What the columns mean

| Column | Fill in | Example |
| --- | --- | --- |
| Rule ID | A unique short name | `work-order-to-jobs` |
| Enabled | Tick to switch the rule on | ☑ |
| Label | The Gmail label it watches | `Work Order` |
| From contains | Only emails whose sender includes this text | `@acme.com` |
| Subject regex | Only emails whose subject matches this pattern | `^Invoice` (starts with "Invoice") |
| Body contains | Only emails whose text includes this | `address` |
| Has attachment | Any, Yes (must have one), or No (must have none) | `Yes` |
| Within hours | Only emails newer than this many hours | `24` |
| Webhook URL | Where the email is sent (given to you) | `https://…/hooks/jobs` |
| Secret name | The name of the secret for that URL (given to you) | `JOBS_SECRET` |
| Headers (JSON) | Extra details some systems need (given to you) | `{"X-Source":"gmail"}` |
| Include body | How much of the email is sent: none, snippet, or text (the full email) | `snippet` |
| After success | A label to add once the email is sent | `Sent/Work Order` |
| Mark read | Tick to mark the email as read once it's sent | ☐ |
| Include our replies | Tick to also send the office's own replies in the thread | ☐ |
| Archive | Tick to move the conversation out of the inbox once it's sent (kept in the inbox if a newer email has arrived in it) | ☐ |

Capital letters don't matter in Label, From contains, Subject regex or Body contains.

## Test a rule before switching it on

Select the rule's row and choose **Webhook Rules → Test selected rule**. Nothing is sent. You'll see the newest emails under that label and, for each one, whether the rule would send it, or why not:

![Test selected rule](images/test-rule.png)

> Not matching: "Quote please" — body doesn't contain "address"

This works on rules that aren't switched on yet, so test first, then tick **Enabled**.

## When something goes wrong

If a delivery fails for good, you get **one email** listing what failed and why. It ends with what to do:

1. **Fix the cause.** The email and the Log's Detail column say what it is (table below).
2. Choose **Webhook Rules → Retry failed deliveries.** Every failed delivery whose rule can now work is sent again straight away.

| The error says | What it means | Fix |
| --- | --- | --- |
| `HTTP 404` | The webhook URL is wrong | Correct the Webhook URL |
| `HTTP 301`, `302`, `307` or `308` | The receiving system moved to another address | Ask for the new URL and put it in Webhook URL |
| `HTTP 401` | The secret doesn't match | Ask whoever set up the system to check the secret |
| `HTTP 500` or `503`, after several tries | The receiving system was down for hours | Check it's back up, then retry |
| Script property … is not set | A secret or key is missing from the script's settings | Ask whoever set up the system to add it |
| Rule was removed or disabled | The rule was switched off before the email was sent | Tick Enabled again if it should send, then retry |
| The email no longer exists | The email was deleted before it could be sent | Nothing to do |
| label not found (in the Run now summary) | No Gmail label has that exact name | Create the label, or fix the Label column |

Short outages fix themselves: a delivery that fails is tried again after 5, 15, 60 and 240 minutes before you hear about it.

## Good to know

- **Each email is sent once per rule.** Changing a rule doesn't resend emails it already handled. To send a failed one again, use **Retry failed deliveries**.
- **Run now** sends anything waiting straight away, if you don't want to wait for the next 5-minute run.
- **Automatic runs** must be on for the script to run by itself. **Webhook Rules → Automatic runs → Status** tells you.
- **Your own replies** are ignored unless a rule ticks **Include our replies**.
- **Archived emails aren't gone.** They keep their labels, so you can find them under the label in Gmail, or through the Log tab's links. If someone replies to an archived conversation, Gmail puts it back in your inbox.
- Don't rename the **Rules**, **Deliveries** or **Log** tabs, and don't edit Deliveries or Log; the script relies on them.
- Never type passwords or keys into the spreadsheet. Secrets live in the script's settings; ask whoever set it up.
- You can rearrange the columns or add your own (such as Notes). If the script reports a missing column, choose **Set up sheet**; it only adds what's missing.

## Screenshots to capture

_For the person preparing this guide; remove this section once the images are in `docs/images/`._

| File | Shows |
| --- | --- |
| `menu.png` | The open **Webhook Rules** menu |
| `rule-row.png` | One complete rule row in the Rules tab |
| `test-rule.png` | The **Test selected rule** dialog with a match and a non-match |
