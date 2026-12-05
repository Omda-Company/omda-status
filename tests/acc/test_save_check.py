from decimal import Decimal

import pytest

from conftest import CUSTOMER_ALIAS, DAY1, PRODUCT_ALIASES


@pytest.mark.parametrize(("raw", "expected"), [
    ("٠١٢٣٤٥٦٧٨٩", "0123456789"),
    ("سـاده", "ساده"),
    ("تَجْرِبَةٌ", "تجربه"),
    ("أ إ آ", "ا ا ا"),
    ("مدرسة على", "مدرسه علي"),
    ("  ٤٠   جرام  ", "40 جرام"),
])
def test_norm(db, raw, expected):
    assert db.execute("select acc.norm(%s)", (raw,)).fetchone() == (expected,)


@pytest.mark.spec_question
def test_save_form_and_links(acc):
    payload = acc.form(**{
        "f.r1.name": "  عميل اختبار ١ ",
        "f.r1.cash": "٥١٥", "f.r1.credit": "١٬٠٨٠", "f.r1.coll": "1,080",
        "f.r1.inv": "١٥٩٥", "f.r2.name": "عميل نقدي تجريبي",
        "f.r2.cash": "-", "f.r2.credit": "بدون", "f.r2.coll": "غير مفهوم",
        "f.r3.name": "", "f.r3.cash": "",
        "b.r5.name": "صنف ا1", "b.r5.open": "٢٫٥", "b.r5.load": "٢ ونص",
        "b.r5.ret": "-", "b.r5.count": "٠", "b.r5.sales": "٥", "b.r5.val": "٥٠٠",
        "b.r5.var": "تفصيل تجريبي", "b.r6.name": "", "b.r6.load": "",
        "b.st.goods": "غير مفهوم", "b.st.disc": "٢٥", "b.st.net": "غير مفهوم",
        "f.vf1.label": "نَقدي", "f.vf1.n": "٢", "f.vf1.v": "١٠٠",
        "f.vf2.label": "تحويل تجريبي", "f.vf2.v": "٢٥",
        **{f"b.dn{d}.n": "١" for d in (200, 100, 50, 20, 10, 5, 1)},
    })
    saved = acc.save(payload)
    kasha = saved["id"]
    assert saved["checks"] == acc.check(kasha)
    assert acc.row(kasha) == ("draft", 500, 25, 475)
    raw, rep, branch, day, user = acc.db.execute(
        "select raw, rep_id, branch_code, day, created_by from acc.kasha where id = %s", (kasha,)
    ).fetchone()
    assert raw["f.r2.coll"] == "غير مفهوم"
    assert raw["b.r5.var"] == "تفصيل تجريبي"
    assert (rep, branch, day, user) == (acc.seed.reps[0], "T01", DAY1, acc.seed.users["entry"])
    assert acc.db.execute(
        "select line_no, customer_id, cash, credit, invoice_total, collection "
        "from acc.kasha_customer_line where kasha_id = %s order by line_no", (kasha,)
    ).fetchall() == [(1, acc.seed.customers[0], 515, 1080, 1595, 1080), (2, None, 0, 0, None, None)]  # العقد: سطور الكاشة = المكتوب، والفاضي null
    assert acc.db.execute(
        'select line_no, product_id, "open", load, ret, count, sales, price, value '
        "from acc.kasha_item_line where kasha_id = %s", (kasha,)
    ).fetchall() == [(5, acc.seed.products[0], Decimal("2.5"), Decimal("2.5"), 0, 0, 5, 100, 500)]
    assert acc.db.execute(
        "select kind, n, value from acc.kasha_vodafone where kasha_id = %s order by line_no", (kasha,)
    ).fetchall() == [("cash", 2, 100), ("transfer", None, 25)]
    assert acc.db.execute(
        "select denom, n from acc.kasha_denom where kasha_id = %s order by denom", (kasha,)
    ).fetchall() == [(d, 1) for d in (1, 5, 10, 20, 50, 100, 200)]


@pytest.mark.spec_question
@pytest.mark.parametrize(("side", "year"), [("f", "٦"), ("b", "٢٦")])
def test_save_form_lookup(acc, side, year):
    payload = acc.form(**{f"{side}.{key}": val for key, val in {
        "rep": "  مـندوب تجريبي ١ ", "d": "١٨", "m": "١", "y": year,
    }.items()})
    del payload["rep_id"], payload["day"]
    kasha = acc.save(payload)["id"]
    assert acc.db.execute(
        "select rep_id, branch_code, day from acc.kasha where id = %s", (kasha,)
    ).fetchone() == (acc.seed.reps[0], "T01", DAY1.replace(year=2026))


@pytest.mark.spec_question
@pytest.mark.parametrize(("line", "name"), tuple(enumerate(
    ("تلقيمة ساده", "تلقيمة محوج", "40 جرام ساده", "40 جرام محوج"), 1
)))
def test_printed_product_names(acc, line, name):
    acc.db.execute(
        "insert into acc.product_alias (alias, product_id) values (acc.norm(%s), %s)",
        (name, acc.seed.products[line - 1]),
    )
    kasha = acc.save(acc.form(**{f"b.r{line}.load": "1", f"b.r{line}.var": "تفصيل تجريبي"}))["id"]
    assert acc.db.execute(
        "select product_id from acc.kasha_item_line where kasha_id = %s and line_no = %s",
        (kasha, line),
    ).fetchone() == (acc.seed.products[line - 1],)


def test_update_draft_and_refuse_approved_edit(acc):
    payload = acc.form()
    kasha = acc.save(payload)["id"]
    updated = {**payload, "id": kasha, "f.r1.cash": "200", "b.r5.load": "2"}
    assert acc.save(updated)["id"] == kasha
    assert acc.row(kasha) == ("draft", 200, 0, 200)
    assert acc.db.execute(
        "select cash from acc.kasha_customer_line where kasha_id = %s", (kasha,)
    ).fetchall() == [(200,)]
    acc.approve(kasha)
    acc.rejected(acc.save, {**updated, "f.r1.cash": "100", "b.r5.load": "1"})
    assert acc.row(kasha) == ("approved", 200, 0, 200)


def flags(acc, kasha, code):
    return [flag for flag in acc.check(kasha) if flag["code"] == code]


@pytest.mark.parametrize(("code", "level", "bad", "good", "expected", "actual"), [
    ("line_total", "warn", {"f.r1.inv": "299"}, {"f.r1.inv": "300"}, 300, 299),
    ("item_sales", "warn", {"b.r5.sales": "2"}, {"b.r5.sales": "3"}, 3, 2),
    ("item_value", "warn", {"b.r5.val": "299"}, {"b.r5.val": "300"}, 300, 299),
    ("credit_no_customer", "block", {"f.r1.credit": "1"}, {"f.r1.credit": "0"}, None, None),
    ("credit_no_customer", "block", {"f.r1.coll": "1"}, {"f.r1.name": CUSTOMER_ALIAS, "f.r1.coll": "1"}, None, None),
    ("item_unknown", "block", {"b.r6.name": "صنف مجهول", "b.r6.count": "1"}, {"b.r6.name": "صنف مجهول", "b.r6.count": "0"}, None, None),
    ("count_missing", "warn", {"b.r5.count": ""}, {"b.r5.count": "0"}, None, None),
    ("front_back", "block", {"f.r1.cash": "299.49"}, {"f.r1.cash": "299.50"}, None, None),
    ("front_back", "block", {"f.r1.cash": "300.51"}, {"f.r1.cash": "300.50"}, None, None),
    ("supply_gap", "warn", {"f.vf1.label": "نقدي", "f.vf1.v": "299.49"}, {"f.vf1.label": "نقدي", "f.vf1.v": "299.50"}, None, None),
    ("supply_gap", "warn", {"f.vf1.label": "نقدي", "f.vf1.v": "300.51"}, {"f.vf1.label": "نقدي", "f.vf1.v": "300.50"}, None, None),
])
@pytest.mark.spec_question
def test_check_boundaries(acc, code, level, bad, good, expected, actual):
    kasha = acc.save(acc.form(**bad))["id"]
    match, = flags(acc, kasha, code)
    assert match["level"] == level
    assert isinstance(match["message"], str) and match["message"].strip()
    if expected is not None:
        assert (match["expected"], match["actual"]) == (expected, actual)
    assert flags(acc, acc.save(acc.form(**good))["id"], code) == []


@pytest.mark.parametrize("entered", ["", "غير مفهوم"])
def test_unwritten_totals_and_cash_fallback(acc, entered):
    kasha = acc.save(acc.form(**{
        "f.r1.inv": entered, "b.r5.sales": entered, "b.r5.val": entered,
        "b.dn100.n": "", "f.vf1.label": "تحويل تجريبي", "f.vf1.v": "15",
    }))["id"]
    assert not {item["code"] for item in acc.check(kasha)} & {
        "line_total", "item_sales", "item_value", "supply_gap",
    }


@pytest.mark.spec_question
@pytest.mark.parametrize(("key", "code"), [("rep_id", "no_rep"), ("day", "no_day")])
def test_missing_required_header(acc, key, code):
    assert flags(acc, acc.save(acc.form())["id"], code) == []
    payload = acc.form()
    del payload[key]
    kasha = acc.save(payload)["id"]
    match, = flags(acc, kasha, code)
    assert match["level"] == "block"
    acc.rejected(acc.approve, kasha)


def test_serial_duplicate_drafts_both_flagged(acc):
    # العقد (قرار 1): المسودتين بيتحفظوا، والاتنين بيطلعلهم serial_dup، والاعتماد ممنوع
    payload = acc.form()
    kasha = acc.save(payload)["id"]
    assert flags(acc, kasha, "serial_dup") == []
    other = acc.save(payload)["id"]
    assert other != kasha
    for k in (kasha, other):
        match, = flags(acc, k, "serial_dup")
        assert match["level"] == "block"
    acc.rejected(acc.approve, kasha)


def test_item_value_uses_written_sales_when_present(acc):
    # العقد (قرار 4): القيمة بتتقارن بالمبيعات المكتوبة لو موجودة (2 × 100 = 200 سليمة)، وغلط المبيعات بيمسكه item_sales
    kasha = acc.save(acc.form(**{"b.r5.sales": "2", "b.r5.val": "200"}))["id"]
    assert flags(acc, kasha, "item_sales")
    assert flags(acc, kasha, "item_value") == []
    assert acc.row(kasha)[1:] == (300, 0, 300)
