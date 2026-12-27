#!/usr/bin/env python3
"""Self-test for parse_statement.py on made-up data. Run it after changing the parser."""
import tempfile
from pathlib import Path

from parse_statement import parse

CARD_HEADER = "transaction_date,account_name,transaction_type,status,merchant,amount,currency\n"
CARD = "Carte de crédit Wealthsimple"


def make_pdf(path, items, boxes):
    """A one-page PDF: items are (x, top, text), boxes are (top, bottom) table rows."""
    ops = [f"43 {792 - bottom} 526 {bottom - top} re S" for top, bottom in boxes]
    for x, top, text in items:
        escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        ops.append(f"BT /F1 8 Tf {x} {792 - top - 8} Td ({escaped}) Tj ET")
    stream = "\n".join(ops).encode("cp1252")
    objects = [
        b"<</Type/Catalog/Pages 2 0 R>>",
        b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
        b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
        b"<</Length %d>>stream\n%s\nendstream" % (len(stream), stream),
        b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n%s\nendobj\n" % (number, body)
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
    out += b"trailer\n<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % (len(objects) + 1, xref)
    path.write_bytes(out)


def pdf_row(top, day, kind, detail, x, amount, currency="CAD"):
    return [(51, top, day), (213, top, kind), (311, top, detail), (x, top, amount), (519, top, currency)]


def header(top):
    return [(51, top, "Transaction Date"), (134, top, "Settlement Date"), (213, top, "Transaction"),
            (311, top, "Description"), (399, top, "Debit"), (465, top, "Credit"), (519, top, "Currency")]


def main():
    tmp = Path(tempfile.mkdtemp())
    debit, credit = 399, 465
    items = [(43, 100, "Compte chèques (34250530) Managed"), *header(134),
             *pdf_row(152, "2026-01-05", "Reimbursement - Atm", "Status: Completed", credit, "$10.00"),
             # wrapped description, date and amount vertically centred in a tall row
             (311, 172, "Status: Completed"), (311, 196, "Payee: SOMEBODY"),
             *pdf_row(184, "2026-01-06", "Deposit - E Transfer", "", credit, "$40.00"),
             *pdf_row(212, "2026-01-07", "Credit Card Payment", "Status: Completed", debit, "$1,300.00"),
             *pdf_row(230, "2026-01-08", "Spend", "Status: Pending", debit, "$5.00"),
             *pdf_row(248, "2026-01-09", "Spend", "Status: Completed", debit, "$6.00", "USD"),
             (43, 280, "Compte épargne (99999999)"), *header(314),
             *pdf_row(332, "2026-01-10", "Interest", "Status: Completed", credit, "$1.00")]
    boxes = [(130, 148), (148, 166), (166, 208), (208, 226), (226, 244), (244, 262), (310, 328), (328, 346)]
    pdf = tmp / "statement.pdf"
    make_pdf(pdf, items, boxes)

    card = tmp / "card.csv"
    card.write_text(CARD_HEADER
                    + f"2026-01-07,{CARD},Payment,Completed,,1300,CAD\n"
                    + f"2026-01-08,{CARD},Purchase,Completed,Grocer,-22.75,CAD\n", encoding="utf-8")
    result = parse([str(pdf), str(card)])
    assert result["sourceRows"] == 8, result
    assert [(t["from"], t["to"], t["amount"]) for t in result["transfers"]] == [("Cash (530)", "Visa -0183", "1300.00")], result
    got = [(r["direction"], r["amount"], r["description"]) for r in result["rows"]]
    assert got == [
        ("deposit", "10.00", "Reimbursement - Atm Status: Completed"),
        ("deposit", "40.00", "Deposit - E Transfer Status: Completed Payee: SOMEBODY"),
        ("withdrawal", "22.75", "Grocer"),
    ], got
    assert [r["reason"] for r in result["held"]] == ["status is Pending", "currency is USD", "unknown account"], result

    # the other sign convention: purchases positive, credits negative
    inverted = tmp / "inverted.csv"
    inverted.write_text(CARD_HEADER
                        + f"2026-01-01,{CARD},Purchase,Completed,Cafe,6.00,CAD\n"
                        + f"2026-01-02,{CARD},Adjustment,Completed,,-30.00,CAD\n", encoding="utf-8")
    assert [r["direction"] for r in parse([str(inverted)])["rows"]] == ["withdrawal", "deposit"]

    export = tmp / "export.csv"
    export.write_text("date_effet,compte_id,description,devise,montant_net_especes\n"
                      "2026-01-03,WK6FFS831CAD,Virement reçu,CAD,40.24\n"
                      "2026-01-04,WK6FFS831CAD,Débit préautorisé,CAD,-286.29\n", encoding="utf-8")
    result = parse([str(export)])
    assert [r["direction"] for r in result["rows"]] == ["deposit"], result
    assert [r["amount"] for r in result["held"]] == ["286.29"], result  # could be a card payment

    alone = parse([str(card)])
    assert not alone["transfers"] and [r["amount"] for r in alone["held"]] == ["1300.00"], alone
    print("ok")


if __name__ == "__main__":
    main()
