---
name: wave-transactions
description: "Import bank and credit card statements into Wave and categorise them, and list, inspect, create, update, delete and analyse Wave bookkeeping transactions for Les Productions Upawa. Use when the user sends a statement or export (Wealthsimple PDF or CSV, pasted rows) to add, or asks about transactions, bank/card activity, categorising entries, credit card payments and other transfers between accounts, reclassifying, cleaning up uncategorised or unreviewed entries, matching deposits to invoice payments, or a transaction summary by account, category or month."
---

# Wave transactions (Les Productions Upawa)

Business: **Les Productions Upawa** (`7735258f-6f93-429a-b869-e9436fb12ecd`), currency **CAD**. Use it unless the user names another one.

A transaction is double entry: money moves through a **payment account** (bank, cash or card) and is categorised into one or more **category lines**. Transfers between the business's own accounts are two linked transactions.

## Leave everything not reviewed

The user reviews entries in Wave. Do not do it for them. `verificationStatus: "NOT_VERIFIED"` is "not reviewed" in the web app.

- Never send `verificationStatus: "VERIFIED"` unless the user asks.
- Anything you create, or whose category or amount you change, ends the job **not reviewed**. New entries start that way. After writing, read them back; set any that say `VERIFIED` with `wave_update_transaction({transactionId, verificationStatus: "NOT_VERIFIED"})`.
- A change to only the date, description or notes keeps whatever state the entry had.
- Do not change the state of entries you did not touch. In a later message, a `VERIFIED` entry may be the user's own review: ask before undoing it.

## Accounts

Use these integer ids without calling `wave_list_accounts`.

| Payment account | `id` | Statement source |
| --- | --- | --- |
| Cash (530) | `1070082500` | Wealthsimple chequing (`34250530` on the PDF, `WK6FFS831CAD` in the activities export) |
| Visa -0183 | `1098877917` | "Carte de crédit Wealthsimple" |
| American Express -82005 | `662702555` | |
| Cash on Hand | `123056325` | |

Others: Épargne (958) `877263229`, Wise - CAD `969437927`, Wave Payments `448041208`, MasterCard -7283 `663853130`, RBC Business -217 `662689585`, RBC Personal -877 `663853129`, Cash (N38) `1093013303` (**USD**).

| Category (not expense) | `id` |
| --- | --- |
| Owner Investment / Drawings (personal money, not a business expense) | `123056331` |
| Accounts Receivable | `123056326` |
| Services (income) | `123056334` |
| Location (income) | `698414608` |
| Redevance (income) | `676450041` |
| Uncategorized Income | `123056332` |
| CELI | `728974029` |

Expense categories — all 44 active, verified 2026-12-27 with `wave_list_accounts({accountType: "expense", activeOnly: true})`:

| Expense category | `id` |
| --- | --- |
| Abonnements | `123056353` |
| Amortissement | `344705422` |
| Assurance | `123056358` |
| Caméra - Fournitures | `681644787` |
| Camera - Objectifs | `681642209` |
| Conseils et services professionnels | `123056372` |
| Depreciation Expense | `123056362` |
| Développement de films | `681642109` |
| Don | `468050015` |
| Entretien et réparation | `123056338` |
| Équipements | `681643213` |
| Formations | `123056371` |
| Fournitures | `123056360` |
| Frais bancaires | `123056352` |
| Frais de comptabilité | `123056369` |
| Frais de déplacement | `123056365` |
| Frais de transactions | `190231605` |
| Frais d'expédition | `627754838` |
| Income Tax Expense | `750147949` |
| Informatique – Équipements | `123056340` |
| Informatique – Hebergement | `123056345` |
| Informatique – Internet | `123056343` |
| Informatique – Logiciels | `123056341` |
| Insurance – Vehicles | `123056359` |
| Intérêts | `123056354` |
| Inventaire | `698412310` |
| Location de matériel | `338421520` |
| Loss on Foreign Exchange | `123056356` |
| Loyer | `123056337` |
| Payroll – Employee Benefits | `123056366` |
| Payroll – Employer's Share of Benefits | `123056367` |
| Payroll – Salary & Wages | `123056368` |
| Publicité | `123056370` |
| Repas et frais de représentation | `123056364` |
| Services publics | `123056361` |
| Services téléphoniques | `123056349` |
| Soin mentale, émotionnelle et physique | `669867098` |
| Sous-contractant | `338408776` |
| Travel Expense - Hotel | `746543549` |
| Travel Expense - Transport | `746545868` |
| Uncategorized Expense | `123056336` |
| Vehicle – Fuel | `123056373` |
| Vehicle – Repairs & Maintenance | `123056374` |
| Vêtements | `361404490` |

## Statement import (the usual job)

Five steps, one confirmation.

### 1. Parse every file in one run

```bash
python3 /Users/soufiane/.agents/skills/wave-transactions/scripts/parse_statement.py statement.pdf card.csv
```

It reads the Wealthsimple chequing PDF, the card CSV and the French "activities-export" CSV (needs `pdfplumber` for PDFs), writes nothing, and returns:

- `transfers`: card payments found on both sides.
- `rows`: ordinary entries, category still to choose.
- `held`: not safe to record as is, with a `reason` (pending, not CAD, unknown account, one side of a transfer). Resolve each with the user or leave it out, and say which.

Check `sourceRows` against what the files show, and read the file yourself if a reason says lines were not read. For an unknown account, ask which Wave account it is, then add it to `ACCOUNTS` in the script. After editing the script, run `test_parse_statement.py` next to it.

Never infer direction from the sign by hand: card exports have come with purchases negative and with purchases positive. A purchase is money out of the card and a payment is money onto it. For other sources, normalise to `date`, account, positive `amount`, `direction` and the description verbatim; ask if the direction is unclear.

### 2. Check what is already in Wave

One call over the statement's range, 3 days wider on each side:

```js
const businessId = "7735258f-6f93-429a-b869-e9436fb12ecd";
let after, rows = [];
do {
  const r = await tools.mcp__waveapps__wave_list_transactions({businessId, first: 100, startDate: "<from>", endDate: "<to>", ...(after && {after})});
  if (r.isError) return r.content[0].text;
  const j = JSON.parse(r.content[0].text);
  rows.push(...j.transactions.map(t => [t.date, t.account?.name, t.direction, t.amount, t.verificationStatus, t.description, t.lines.map(l => l.account?.name).join("+"), t.id].join(" | ")));
  after = j.pageInfo.hasNextPage ? j.pageInfo.endCursor : null;
} while (after);
return rows;
```

- A duplicate matches on **account + direction + amount + date**. Never on description alone: they repeat, and the far side of a transfer is renamed `Created Transfer: …`.
- Count matches. Two identical rows in the statement and one in Wave means one is still missing.
- Same amount 1 or 2 days apart may be posting lag: ask. A different amount is a different transaction.

### 3. Categorise by precedent

What the books did before beats the statement's own category column.

| Row | Record as |
| --- | --- |
| `Reimbursement - Atm` | Owner Investment / Drawings |
| `L'intermarche St-Valli` | Owner Investment / Drawings |
| Chequing `Credit Card Payment` + card `Payment` | transfer, Cash (530) to Visa -0183 |
| `AMEX BILL PYMT` or `Débit préautorisé` + `PAIEMENT REÇU - MERCI` on the Amex | transfer, Cash (530) to American Express -82005 |

For anything else, look up `wave_list_transactions({description: "<short merchant name>"})` (matches part of the description, any case) and reuse the most recent category. If recent entries disagree, ask. With no precedent, propose one and mark it as a guess, or hold the row.

A deposit from a client goes through [invoice matching](#matching-deposits-to-invoices) first. The activities export has no payer name (`Virement Interac® reçu`), so match by amount and date, then confirm the customer with the user.

### 4. Propose once

One table: date, description, amount, direction, account, and category or "transfer from → to". State how many will be created, already exist, or are held, and which categories are guesses. A transfer is one line that creates two entries. Wait for one confirmation, then write everything in it without asking again.

### 5. Write, then verify

```js
const businessId = "7735258f-6f93-429a-b869-e9436fb12ecd";
const jobs = [
  ["wave_create_transaction", {date: "<date>", description: "<verbatim>", amount: "<amount>", direction: "withdrawal", accountId: 1098877917, categoryAccountId: 123056331}],
  ["wave_create_transfer", {date: "<date>", description: "<bank-side description>", amount: "<amount>", fromAccountId: 1070082500, toAccountId: 1098877917}],
];
const out = [];
for (const [tool, args] of jobs) {
  const r = await tools[`mcp__waveapps__${tool}`]({businessId, ...args});
  out.push({date: args.date, amount: args.amount, ok: !r.isError, result: r.isError ? r.content[0].text : JSON.parse(r.content[0].text).transaction.id});
  if (r.isError) break;
}
return out;
```

A failed Wave call **returns** `isError: true`; it does not throw. After an error, run step 2 again before retrying, so nothing is created twice. Without a script tool, make the same calls one at a time.

When done, run step 2 again and check every new entry: date, account, direction, amount, category, both sides of each transfer, and `NOT_VERIFIED`. Report created, already there, held and failed.

## Transfers between the business's own accounts

Card payments and account-to-account moves are not income or expense. Use **one** `wave_create_transfer` (`fromAccountId` = money left, `toAccountId` = money arrived). Wave writes the withdrawal, the matching deposit and the `Transfer Clearing` account that links them.

- Never build the sides yourself with `wave_create_transaction` or `wave_update_transaction`. A `Transfer Clearing` category fails ("equal amount of debit and credit"), a bank or card account as category fails ("Physical accounts cannot be used as line items"), and placeholder categories cannot be moved to `Transfer Clearing` afterwards.
- Both sides must be new. If one is already in Wave, do not call it, or that side counts twice. Tell the user; with their OK, delete a manual entry and record the transfer, or leave it for them to link in Wave.
- Only one side in the files: check Wave for the other. If neither is there and the user names the other account, one call records both.
- Same currency only. Transfers involving the USD account are untested.
- To remove one, delete a side, list the range, and delete the other side if it is still there (whether Wave removes it for you is untested). Do not change the amount or category of a transfer side.

## Matching deposits to invoices

A client paying an invoice belongs to `wave_record_invoice_payment`, not to a manual deposit (even one categorised `Accounts Receivable`).

1. Candidates: a description with an invoice number, a customer name, "payment" or "Invoice #". E-transfer rows on the PDF name the payer under `Payee`.
2. `wave_list_invoices` with `pageSize: 200` for status `unpaid`, `partial`, `overdue`, and `paid` (to catch ones already recorded), then `wave_get_invoice` for `payments[]`, `invoice_amount_due` and `status`.
3. Accept a match on invoice number + amount + customer. Customer + exact amount without a number: confirm. Amount alone is not enough.
4. If a payment with that amount and date is already on the invoice, or it is `paid`, stop. Never record a payment twice.
5. Approve a `draft` first (`wave_approve_invoice`). Record with `amount` as a number, `paymentDate` from the row, and `paymentAccountId` = where the money landed. **Always pass `paymentMethod`** (it defaults to `bank_transfer`): use what the row shows, else `"other"`.
6. A partial payment needs the user to confirm it belongs to that invoice.
7. No match: record an income transaction (Services, Location or Redevance) with `customerId` when the customer is known (`Number(internalId)` from `wave_list_customers`), or hold it. Transactions carry no sales tax; taxable sales belong on invoices.

The payment shows up as a transaction too: include it in the final check, not reviewed. Undo it with `wave_delete_invoice_payment`, not by deleting the transaction.

## Single create, update, delete

- **Create:** `amount` is a positive decimal string, `direction` is `deposit` or `withdrawal`. `notes`, `customerId` and `tagIds` are optional. The business has no tags; do not invent any.
- **Update:** `wave_update_transaction` changes `date`, `description`, `notes` and `verificationStatus` on anything; `amount`, category, customer and tags only on single-category transactions. Read it with `wave_get_transaction`, show the change, confirm, verify. Setting only the review state needs no prior read.
- **Delete:** `wave_delete_transaction` cannot be undone; leave reconciled periods alone. Confirm naming date, description and amount, then verify.

## Analysing and cleanup

- List with `first: 100`, `sort: "DATE_DESC"`, paging with `after`. Filters: `startDate`, `endDate`, `description`, `tagIds`.
- Summarise by direction, payment account, category and month. Report transfers once and say so: raw totals count both sides.
- `NOT_VERIFIED` is the user's review queue: give the count, not a fix.
- Flag `Uncategorized *`, `No Description`, amounts of $0.10 or less, and `Accounts Receivable` deposits that may be unrecorded invoice payments.
- Most entries are `Owner Investment / Drawings`. Reclassify one to a business expense only after the user confirms that row.
- Offer fixes after the summary; edit nothing before the user confirms.

## When a call fails

| Symptom | Cause and fix |
| --- | --- |
| `wave_create_transfer` does not exist, `verificationStatus` comes back unchanged, or `No active account with id …` for an account above | The MCP server is an old build. Run `npm run build` in `/Users/soufiane/GitHub/waveapps-mcp`, then restart the MCP client. |
| `Internal Error` on a write | Do not assume either way: run step 2 before anything else. |
| Auth or session error | Ask the user to run `node /Users/soufiane/GitHub/waveapps-mcp/dist/server.js login`. Do not start a sign-in yourself. |

## Do not

- Do not mark anything reviewed.
- Do not guess account ids or customer ids.
- Do not record a card payment or transfer as two transactions, or as income or expense.
- Do not create placeholder or test entries in the real books to get around an error; report it.
- Do not create a deposit for a client invoice payment when `wave_record_invoice_payment` applies.
- Do not edit, reclassify or delete anything the user has not confirmed.
