from collections import Counter

import pytest

from conftest import CUSTOMER_ALIAS, DAY1, DAY2
from test_posting import full_form


@pytest.fixture
def closed(acc):
    kasha = acc.save(full_form(acc))["id"]
    acc.approve(kasha)
    return acc


def one(acc, name, *args):
    result = acc.call(name, *args)
    return result[0] if isinstance(result, list) and len(result) == 1 and isinstance(result[0], dict) else result


def treasury(acc, branch, start, end):
    out = []
    for a in one(acc, "report_treasury", branch, start, end)["accounts"]:
        out += [{**m, "account_code": a["account"]} for m in a["moves"]]
    return out


def customer(acc, cid):
    return one(acc, "report_customer", cid)["moves"]


def rep(acc, rid):
    r = one(acc, "report_rep", rid)
    return {"balance_1300": r["money_due"], "balance_1490": r["diffs"], "stock": r["van"]}


def sales(acc, start, end):
    return one(acc, "report_sales", start, end)["rows"]


DAY_KEYS = {"cash_sales": "cash", "credit_sales": "credit", "collections": "collections",
            "supply_total": "supply", "cash": "physical", "vodafone": "transfer", "gap": "gap", "status": "status"}


def trial(acc, day, expected):
    rows = [{**r, "account_code": r["account"]} for r in one(acc, "report_trial_balance", day)["accounts"]]
    assert rows
    assert sum(row["balance"] for row in rows) == 0
    assert sum(row["debit"] for row in rows) == sum(row["credit"] for row in rows)
    assert all(row["debit"] - row["credit"] == row["balance"] for row in rows)
    assert {str(row["account_code"]): row["balance"] for row in rows if row["balance"]} == expected


@pytest.mark.spec_question
def test_day_report(closed):
    acc = closed
    acc.save(acc.form(rep=1))
    rows = {str(row["rep_id"]): {k: row[v] for k, v in DAY_KEYS.items()} | {"rep_id": row["rep_id"]} for row in acc.call("report_day", DAY1)}
    approved, draft = (rows[str(rep)] for rep in acc.seed.reps[:2])
    assert [approved[k] for k in (
        "status", "cash_sales", "credit_sales", "collections", "supply_total", "cash", "vodafone", "gap",
    )] == ["approved", 300, 175, 75, 375, 325, 35, 15]
    assert draft["status"] == "draft"
    assert str(acc.seed.reps[0]) not in {
        str(row["rep_id"]) for row in acc.call("report_day", DAY2) if row["status"] == "approved"
    }


@pytest.mark.spec_question
def test_treasury_report_by_branch_and_running_balance(closed):
    acc = closed
    acc.approve(acc.save(acc.form(rep=2, day=DAY2))["id"])
    acc.approve(acc.save(acc.form(day=DAY2, **{"b.r5.open": "1", "b.r5.load": "2"}))["id"])
    rows = treasury(acc, "T01", DAY1, DAY2)
    cash = [row for row in rows if str(row["account_code"]) == "1100"]
    vodafone = [row for row in rows if str(row["account_code"]) == "1110"]
    assert [(r["day"], r["debit"], r["credit"]) for r in cash] == [
        (str(DAY1), 325, 0), (str(DAY2), 300, 0),
    ]
    assert cash[0]["balance"] == 325
    assert cash[1]["balance"] == 625
    line, = vodafone
    assert (line["day"], line["debit"], line["credit"], line["balance"]) == (str(DAY1), 35, 0, 35)
    assert len(rows) == 3
    assert treasury(acc, "T02", DAY1, DAY1) == []


@pytest.mark.spec_question
def test_customer_report_running_balance(closed):
    acc = closed
    rows = customer(acc, acc.seed.customers[0])
    assert [(r["day"], r["debit"], r["credit"], r["balance"]) for r in rows] == [
        (str(DAY1), 175, 0, 175), (str(DAY1), 0, 75, 100),
    ]
    assert customer(acc, acc.seed.customers[1]) == []


@pytest.mark.spec_question
def test_receivables_only_positive_and_branch_scoped(closed):
    acc = closed
    rows = acc.call("report_receivables", "T01")
    assert {str(r["customer_id"]): r["balance"] for r in rows} == {str(acc.seed.customers[0]): 100}
    assert acc.call("report_receivables", "T02") == []


@pytest.mark.spec_question
def test_rep_report_money_difference_and_van_items(closed):
    acc = closed
    other = acc.save(acc.form(rep=1, **{"f.r1.cash": "275"}))["id"]
    acc.approve(other, reason="فرق تجريبي")
    result = rep(acc, acc.seed.reps[0])
    assert (result["balance_1300"], result["balance_1490"]) == (15, 0)
    assert {str(row["product_id"]): row["qty"] for row in result["stock"] if row["qty"]} == {
        str(acc.seed.products[0]): 1,
    }
    result = rep(acc, acc.seed.reps[1])
    assert (result["balance_1300"], result["balance_1490"]) == (0, 25)


@pytest.mark.spec_question
def test_sales_report_groups_by_rep_product_day_and_excludes_draft(closed):
    acc = closed
    acc.save(acc.form(rep=1))
    acc.approve(acc.save(acc.form(rep=2, day=DAY2))["id"])
    rows = sales(acc, DAY1, DAY1)
    assert [(str(r["rep_id"]), str(r["product_id"]), r["day"], r["qty"], r["value"]) for r in rows] == [
        (str(acc.seed.reps[0]), str(acc.seed.products[0]), str(DAY1), 5, 500),
    ]


@pytest.mark.spec_question
def test_trial_balance_after_approval_reversal_and_reapproval(closed):
    acc = closed
    expected = {"1100": 325, "1110": 35, "1200": 100, "1300": 15, "4100": -500, "4190": 25}
    trial(acc, DAY1, expected)
    kasha = acc.db.execute("select id from acc.kasha where status = 'approved'").fetchone()[0]
    acc.unapprove(kasha)
    trial(acc, DAY1, {})
    acc.approve(kasha)
    trial(acc, DAY1, expected)


@pytest.mark.spec_question
def test_two_days_three_reps_collection_shortage_and_correction(acc):
    a_day1 = acc.form(**{"f.r1.name": CUSTOMER_ALIAS, "f.r1.cash": "100", "f.r1.credit": "200"})
    b_day1 = acc.form(rep=1, **{
        "f.r1.cash": "200", "b.r5.load": "2", "f.vf1.label": "نقدي", "f.vf1.v": "180",
    })
    c_day1 = acc.form(rep=2, **{"f.r1.cash": "100", "b.r5.load": "1"})
    for payload in (a_day1, b_day1, c_day1):
        acc.approve(acc.save(payload)["id"])
    trial(acc, DAY1, {"1100": 380, "1200": 200, "1300": 20, "4100": -600})

    a_day2 = acc.form(day=DAY2, **{
        "f.r1.name": CUSTOMER_ALIAS, "f.r1.cash": "0", "f.r1.coll": "120", "b.r5.load": "0",
    })
    acc.approve(acc.save(a_day2)["id"])
    b_day2 = acc.form(rep=1, day=DAY2, **{"f.r1.cash": "100", "b.r5.load": "1"})
    kasha = acc.save(b_day2)["id"]
    acc.approve(kasha)
    trial(acc, DAY2, {"1100": 600, "1200": 80, "1300": 20, "4100": -700})
    acc.unapprove(kasha)
    trial(acc, DAY2, {"1100": 500, "1200": 80, "1300": 20, "4100": -600})
    acc.save({**b_day2, "id": kasha, "f.r1.cash": "200", "b.r5.load": "2"})
    acc.approve(kasha)
    c_day2 = acc.form(rep=2, day=DAY2, **{"f.r1.cash": "100", "b.r5.load": "1"})
    acc.approve(acc.save(c_day2)["id"])

    trial(acc, DAY2, {"1100": 800, "1200": 80, "1300": 20, "4100": -900})
    trial(acc, DAY1, {"1100": 380, "1200": 200, "1300": 20, "4100": -600})
    rows = customer(acc, acc.seed.customers[0])
    assert [(r["day"], r["debit"], r["credit"], r["balance"]) for r in rows] == [
        (str(DAY1), 200, 0, 200), (str(DAY2), 0, 120, 80),
    ]
    reps = [str(rep) for rep in acc.seed.reps]
    rows = sales(acc, DAY1, DAY2)
    assert Counter((str(r["rep_id"]), r["day"], r["qty"], r["value"]) for r in rows if r["qty"]) == Counter([
        (reps[0], str(DAY1), 3, 300), (reps[1], str(DAY1), 2, 200), (reps[2], str(DAY1), 1, 100),
        (reps[1], str(DAY2), 2, 200), (reps[2], str(DAY2), 1, 100),
    ])
    result = rep(acc, acc.seed.reps[1])
    assert (result["balance_1300"], result["balance_1490"]) == (20, 0)
    assert all(row["qty"] == 0 for row in result["stock"])
    for branch, expected in (("T01", 600), ("T02", 200)):
        rows = treasury(acc, branch, DAY1, DAY2)
        assert sum(r["debit"] - r["credit"] for r in rows) == expected
    acc.db.execute("set constraints all immediate")
