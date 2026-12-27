#!/usr/bin/env python3
"""Normalise Wealthsimple exports into rows ready to record in Wave.

Usage: parse_statement.py FILE [FILE ...]

Reads the chequing activity statement (PDF), the credit card activity CSV and the
French "activities-export" CSV. Pass every file of a batch in one run, so a card
payment that appears in two of them comes out once, as a transfer. Prints JSON and
writes nothing. Categories are not guessed.

  transfers  one wave_create_transfer each
  rows       one wave_create_transaction each, category still to choose
  held       not safe to record as is; "reason" says why
"""
import csv
import json
import re
import sys
from datetime import date

CASH = ("Cash (530)", 1070082500)
VISA = ("Visa -0183", 1098877917)
# Source account as it appears in an export -> (Wave account name, integer id).
ACCOUNTS = {
    "34250530": CASH,  # chequing number on the PDF statement
    "WK6FFS831CAD": CASH,  # the same chequing account in the activities export
    "Carte de crédit Wealthsimple": VISA,
}
DATE = re.compile(r"\d{4}-\d{2}-\d{2}$")
SECTION = re.compile(r"\((?=\w*\d)(\w{6,})\)")  # "(34250530)", not "(WSII)" or "(855)"
# Bank-side wording for money that left to pay a card or another account.
PAYS_A_CARD = re.compile(r"credit card payment|bill pymt|carte de cr|d[ée]bit pr[ée]autoris[ée]", re.I)


def row(day, source, direction, amount, description, currency="CAD", status="Completed", **extra):
    name, account_id = ACCOUNTS.get(source, (None, None))
    out = {
        "date": day, "account": name or f"UNKNOWN ({source})", "accountId": account_id,
        "direction": direction, "amount": f"{amount:.2f}", "description": description, **extra,
    }
    if account_id is None:
        out["reason"] = "unknown account"
    elif currency != "CAD":
        out["reason"] = f"currency is {currency}"
    elif status != "Completed":
        out["reason"] = f"status is {status}"
    return out


def read_card_csv(records):
    """Wealthsimple has shipped both signs for purchases, so read the convention off the file."""
    sign = lambda r: 1 if float(r["amount"]) > 0 else -1
    purchase_signs = {sign(r) for r in records if r["transaction_type"] == "Purchase"}
    if not purchase_signs:  # fall back on payments, which carry the opposite sign
        purchase_signs = {-sign(r) for r in records if r["transaction_type"] == "Payment"}
    purchase = purchase_signs.pop() if len(purchase_signs) == 1 else None
    for r in records:
        kind = r["transaction_type"]
        if kind == "Purchase":
            direction = "withdrawal"
        elif kind == "Payment":
            direction = "deposit"
        else:
            direction = None if purchase is None else ("withdrawal" if sign(r) == purchase else "deposit")
        out = row(r["transaction_date"], r["account_name"], direction or "unknown", abs(float(r["amount"])),
                  r["merchant"] or kind, r["currency"], r["status"], **({"cardPayment": True} if kind == "Payment" else {}))
        if direction is None:
            out["reason"] = f"cannot tell the direction of this {kind}"
        yield out


def read_activities_csv(records):
    for r in records:
        if not DATE.match(r["date_effet"] or ""):
            continue  # trailing "as of" line
        amount = float(r["montant_net_especes"])
        yield row(r["date_effet"], r["compte_id"], "withdrawal" if amount < 0 else "deposit",
                  abs(amount), r["description"], r["devise"])


def read_csv(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        header = set(reader.fieldnames or [])
        records = list(reader)
    if {"transaction_date", "account_name", "transaction_type", "status", "merchant", "amount", "currency"} <= header:
        return list(read_card_csv(records))
    if {"date_effet", "compte_id", "description", "devise", "montant_net_especes"} <= header:
        return list(read_activities_csv(records))
    sys.exit(f"{path}: unknown CSV layout, columns are {sorted(header)}")


def read_pdf(path):
    """One drawn row per transaction: descriptions wrap, and only the column says debit or credit."""
    import pdfplumber

    rows, source, columns = [], "?", None
    with pdfplumber.open(path) as pdf:
        for number, page in enumerate(pdf.pages, 1):
            words = page.extract_words()
            tables = page.find_tables()
            inside = lambda w, box: box[1] <= (w["top"] + w["bottom"]) / 2 < box[3]
            loose = {}
            for w in words:
                if not any(inside(w, t.bbox) for t in tables):
                    loose.setdefault(round(w["top"]), []).append(w["text"])
            events = [(top, "section", " ".join(text)) for top, text in loose.items()]
            events += [(r.bbox[1], "row", r.bbox) for t in tables for r in t.rows]
            parsed = 0
            for _, kind, value in sorted(events, key=lambda e: e[0]):
                if kind == "section":
                    found = SECTION.search(value)
                    source = found.group(1) if found else source
                    continue
                cell = sorted((w for w in words if inside(w, value)), key=lambda w: (round(w["top"]), w["x0"]))
                text = [w["text"] for w in cell]
                if "Debit" in text and "Currency" in text:
                    x = {w["text"]: w["x0"] for w in cell}
                    starts = sorted(w["x0"] for w in cell if w["text"] == "Transaction")
                    columns = {"date": starts[0], "kind": starts[-1], "detail": x["Description"], "debit": x["Debit"], "credit": x["Credit"]}
                    continue
                if not columns:
                    continue
                dates = [w for w in cell if DATE.match(w["text"]) and abs(w["x0"] - columns["date"]) < 3]
                amounts = [w for w in cell if w["text"].lstrip("-").startswith("$") and w["x0"] >= columns["debit"] - 3]
                if len(dates) != 1 or len(amounts) != 1:
                    continue  # counted by the completeness check below
                amount = amounts[0]
                nearer_debit = abs(amount["x0"] - columns["debit"]) < abs(amount["x0"] - columns["credit"])
                # Two text columns, each possibly wrapped: read the type column first, then the detail column.
                prose = [w for w in cell if columns["kind"] - 3 <= w["x0"] < columns["debit"] - 3]
                prose.sort(key=lambda w: w["x0"] >= columns["detail"] - 3)  # stable: keeps line order
                description = " ".join(w["text"] for w in prose)
                status = re.search(r"Status: (\w+)", description)
                currency = next((w["text"] for w in cell if re.fullmatch(r"[A-Z]{3}", w["text"]) and w["x0"] > columns["credit"]), "CAD")
                rows.append(row(dates[0]["text"], source, "withdrawal" if nearer_debit else "deposit",
                                float(re.sub(r"[^\d.]", "", amount["text"])), description, currency,
                                status.group(1) if status else "Completed"))
                parsed += 1
            dated = [w for w in words if columns and DATE.match(w["text"]) and abs(w["x0"] - columns["date"]) < 3]
            if len(dated) != parsed:
                rows.append({"reason": f"{path}: page {number} shows {len(dated)} dated lines but {parsed} were read; read the PDF"})
    if not columns:
        sys.exit(f"{path}: no transaction table found")
    return rows


def pair_transfers(rows):
    """A card payment and the bank withdrawal that paid it: same amount, at most 2 days apart."""
    days = lambda a, b: abs((date.fromisoformat(a["date"]) - date.fromisoformat(b["date"])).days)
    used, transfers = set(), []
    for j, card in enumerate(rows):
        if not card.get("cardPayment") or "reason" in card:
            continue
        matches = [(days(out, card), i) for i, out in enumerate(rows)
                   if i not in used and "reason" not in out and out["direction"] == "withdrawal"
                   and out["accountId"] == CASH[1] and out["amount"] == card["amount"] and days(out, card) <= 2]
        clear = [m for m in matches if PAYS_A_CARD.search(rows[m[1]]["description"])]
        if not clear:
            for _, i in matches:
                rows[i]["reason"] = "same amount as a card payment: confirm whether it is the transfer"
            continue
        i = min(clear)[1]
        used |= {i, j}
        out = rows[i]
        transfers.append({
            "date": out["date"], "description": out["description"], "amount": out["amount"],
            "from": out["account"], "fromAccountId": out["accountId"],
            "to": card["account"], "toAccountId": card["accountId"],
        })
    rest = [r for i, r in enumerate(rows) if i not in used]
    for r in rest:
        if r.pop("cardPayment", False) or PAYS_A_CARD.search(r.get("description", "")):
            r.setdefault("reason", "one side of a transfer, or a bill payment: find the other account")
    return transfers, rest


def parse(paths):
    rows = []
    for path in paths:
        rows += read_pdf(path) if path.lower().endswith(".pdf") else read_csv(path)
    dates = sorted(r["date"] for r in rows if "date" in r)
    count = len(dates)
    transfers, rest = pair_transfers(rows)
    return {
        "sourceRows": count, "range": [dates[0], dates[-1]] if dates else None,
        "transfers": transfers,
        "rows": [r for r in rest if "reason" not in r],
        "held": [r for r in rest if "reason" in r],
    }


if __name__ == "__main__":
    if not sys.argv[1:]:
        sys.exit(__doc__)
    print(json.dumps(parse(sys.argv[1:]), indent=2, ensure_ascii=False))
