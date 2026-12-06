# Demo emails

Emails to send to the demo mailbox from two other accounts (here "account A" and "account B"), and the label to apply to each. Most are labeled by hand, the way an office manager uses judgment; #8 is labeled by a Gmail filter as it arrives, the way email that only needs processing is handled. Together they exercise every sample rule in `rules.tsv`, every column of the dispatch board, the Slack alert, the Replied stamp and **Test selected rule**. Tidewater Home Services and its customers are fictional; use the text as written.

| # | From | Subject | Label(s) | What it shows |
| --- | --- | --- | --- | --- |
| 1 | A | Repair request: leaking water heater | Work Order | A work-order slip with the address from a labeled line |
| 2 | B | Garbage disposal jammed again | Work Order | A work-order slip with the address found in a sentence |
| 3 | A | Water everywhere in the kitchen | Urgent, Work Order | A pink urgent slip, a Slack message, and a work order for the same email |
| 4 | B | Invoice INV-1042 for November (PDF attached) | Invoice | A bookkeeping slip; the email is marked read and labeled Sent/Invoice |
| 5 | B | Question about my invoice (no attachment) | Invoice | **Test selected rule** on invoice-to-books: "has no attachment" |
| 6 | A | How much to re-pipe a bathroom? | Estimate Request | Nothing is sent (the rule is off); **Test selected rule** shows it would match, and warns about the missing CRM properties |
| 7 | Demo mailbox | Reply to #1 | (already labeled) | The **Replied** stamp on slip #1 |
| 8 | B | Order receipt #58213 | Receipt (applied by a Gmail filter) | Processed without being read: a bookkeeping slip, then the email is marked read and archived |

**Before sending anything,** create the Gmail filter for #8 in the demo mailbox: **Settings → See all settings → Filters and Blocked Addresses → Create a new filter**. In **Subject**, enter `Order receipt`. Choose **Create filter**, tick **Apply the label: Receipt**, and choose **Create filter** again. Don't tick **Skip the Inbox**: the rule archives the email only after it has been delivered, so an email that fails to deliver stays in sight.

Send 1–6 and 8, label 1–6 by hand (8 is labeled by the filter), and choose **Run now**. Then send the reply (#7) from the demo mailbox and choose **Run now** again.

## 1. Repair request: leaking water heater

> Hi,
>
> Our water heater started leaking this morning. There's a small puddle around the base and it's getting bigger. Could someone come take a look?
>
> Address: 12 Bay St, Unit 4
>
> Thanks,
> Dana

## 2. Garbage disposal jammed again

> Hello,
>
> The garbage disposal at 1450 Pacific Coast Hwy is jammed again, same as last spring. It hums but won't turn. Any chance someone could stop by this week?
>
> Thank you

## 3. Water everywhere in the kitchen

> Please send someone as soon as you can. A pipe under the kitchen sink burst and there's water all over the floor. I've turned off the valve under the sink but it's still dripping.
>
> We're at 22 Ocean Ave.

## 4. Invoice INV-1042 for November

Attach any small PDF and rename it `INV-1042.pdf`.

> Hi,
>
> Please find attached invoice INV-1042 for parts delivered in November. Payment is due in 30 days.
>
> Coast Plumbing Supply, Accounts Receivable

## 5. Question about my invoice

> Hi, I think I was charged twice on my last invoice. Could someone check? No attachment, just a question.

## 6. How much to re-pipe a bathroom?

> Hi,
>
> We're thinking about re-piping our upstairs bathroom. Could you give us a rough estimate, or come out to quote it?
>
> Address: 9 Harbor View Drive

## 7. Reply to #1 (from the demo mailbox)

> Hi Dana, thanks for letting us know. A technician will be there tomorrow between 9 and 11.

## 8. Order receipt #58213

From account B. Don't label it; the filter does.

> Thanks for your order.
>
> Order #58213: 2 × 3/4" copper elbows, 1 × 40-gallon water heater anode rod. Total $86.40, charged to the card on file.
>
> Coast Plumbing Supply
