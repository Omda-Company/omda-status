from collections import Counter
from decimal import Decimal

import psycopg
import pytest

from conftest import CUSTOMER_ALIAS, DAY1, DAY2


def journal_ids(acc, kasha):
    return acc.db.execute(
        "select id, day from acc.journal where kasha_id = %s", (kasha,)
    ).fetchall()


def lines(acc, journal):
    return Counter(acc.db.execute(
        "select account::text, party_id::text, debit, credit "
        "from acc.journal_line where journal_id = %s", (journal,)
    ).fetchall())


def moves(acc, kasha):
    return Counter(acc.db.execute(
        "select kind, product_id, from_loc, to_loc, qty "
        "from acc.stock_move where kasha_id = %s", (kasha,)
    ).fetchall())


def balances(acc):
    ledger = dict(acc.db.execute(
        "select (account::text, party_id::text)::text, sum(debit - credit) "
        "from acc.journal_line group by account, party_id having sum(debit - credit) <> 0"
    ).fetchall())
    stock = dict(acc.db.execute(
        "select (product_id, place)::text, sum(delta) from ("
        "select product_id, to_loc as place, qty as delta from acc.stock_move "
        "union all select product_id, from_loc, -qty from acc.stock_move"
        ") as m group by product_id, place having sum(delta) <> 0"
    ).fetchall())
    return ledger, stock


def full_form(acc):
    return acc.form(**{
        "f.r1.name": CUSTOMER_ALIAS, "f.r1.credit": "175", "f.r1.coll": "75",
        "b.st.disc": "25", "b.r5.load": "7", "b.r5.ret": "1", "b.r5.count": "1",
        "b.r5.sales": "10",  # Warning only. Stock must use the calculated five.
        "f.vf1.label": "نقدي", "f.vf1.v": "900", "f.vf2.label": "تحويل تجريبي",
        "f.vf2.v": "35", "b.dn200.n": "1", "b.dn100.n": "1",
        "b.dn20.n": "1", "b.dn5.n": "1",
    })


@pytest.mark.spec_question
def test_complete_posting(acc):
    kasha = acc.save(full_form(acc))["id"]
    acc.approve(kasha)
    assert acc.row(kasha) == ("approved", 500, 25, 475)
    assert acc.db.execute(
        "select approved_by, approved_at is not null from acc.kasha where id = %s", (kasha,)
    ).fetchone() == (acc.seed.users["reviewer"], True)
    (journal, day), = journal_ids(acc, kasha)
    assert day == DAY1
    rep, cust = str(acc.seed.reps[0]), str(acc.seed.customers[0])
    expected = [
        ("4100", "T01", 0, 500), ("4190", "T01", 25, 0),
        ("1300", rep, 300, 0), ("1200", cust, 175, 0),
        ("1300", rep, 75, 0), ("1200", cust, 0, 75),
        ("1100", "T01", 325, 0), ("1300", rep, 0, 325),
        ("1110", "T01", 35, 0), ("1300", rep, 0, 35),
    ]
    assert lines(acc, journal) == Counter(expected)
    assert sum(row[2] for row in expected) == sum(row[3] for row in expected) == 935
    acc.db.execute("set constraints all immediate")
    van = f"VAN:{rep}"
    product = acc.seed.products[0]
    assert moves(acc, kasha) == Counter([
        ("load", product, "WH:T01", van, 7),
        ("ret", product, van, "WH:T01", 1),
        ("sale", product, van, "CUST", 5),
    ])
    assert balances(acc)[1] == {
        f"({product},WH:T01)": -6, f"({product},{van})": 1, f"({product},CUST)": 5,
    }


@pytest.mark.spec_question
@pytest.mark.parametrize(("cash", "transfer", "balance"), [
    ("280", "10", 10), ("300", "10", -10), ("290", "10", 0),
])
def test_rep_shortage_and_surplus(acc, cash, transfer, balance):
    kasha = acc.save(acc.form(**{
        "f.vf1.label": "نقدي", "f.vf1.v": cash,
        "f.vf2.label": "تحويل تجريبي", "f.vf2.v": transfer,
    }))["id"]
    acc.approve(kasha)
    (journal, _), = journal_ids(acc, kasha)
    posted = lines(acc, journal)
    assert sum((dr - cr) * n for (code, _, dr, cr), n in posted.items() if code == "1300") == balance
    assert posted[("1100", "T01", Decimal(cash), 0)] == 1
    assert posted[("1110", "T01", Decimal(transfer), 0)] == 1


@pytest.mark.spec_question
@pytest.mark.parametrize(("front", "debit", "credit"), [("275", 25, 0), ("325", 0, 25)])
def test_override_requires_reason_and_posts_both_directions(acc, front, debit, credit):
    kasha = acc.save(acc.form(**{"f.r1.cash": front}))["id"]
    acc.rejected(acc.approve, kasha)
    acc.rejected(acc.approve, kasha, reason="")
    assert journal_ids(acc, kasha) == []
    acc.approve(kasha, reason="فرق تجريبي")
    assert acc.db.execute("select override_reason from acc.kasha where id = %s", (kasha,)).fetchone() == (
        "فرق تجريبي",
    )
    (journal, _), = journal_ids(acc, kasha)
    posted = lines(acc, journal)
    assert posted[("1490", str(acc.seed.reps[0]), debit, credit)] == 1
    assert sum((dr - cr) * n for (_, _, dr, cr), n in posted.items()) == 0
    acc.db.execute("set constraints all immediate")


@pytest.mark.spec_question
@pytest.mark.parametrize("front", ["299.50", "300.50"])
def test_balanced_approval_at_tolerance(acc, front):
    kasha = acc.save(acc.form(**{"f.r1.cash": front}))["id"]
    assert "front_back" not in {flag["code"] for flag in acc.check(kasha)}
    acc.approve(kasha)
    acc.db.execute("set constraints all immediate")
    (journal, _), = journal_ids(acc, kasha)
    assert sum((dr - cr) * n for (_, _, dr, cr), n in lines(acc, journal).items()) == 0


@pytest.mark.spec_question
def test_zero_lines_and_default_cash(acc):
    kasha = acc.save(acc.form(**{"f.vf1.label": "تحويل تجريبي", "f.vf1.v": "20", "b.dn100.n": ""}))["id"]
    acc.approve(kasha, role="admin")
    (journal, _), = journal_ids(acc, kasha)
    rep = str(acc.seed.reps[0])
    assert lines(acc, journal) == Counter([
        ("4100", "T01", 0, 300), ("1300", rep, 300, 0),
        ("1100", "T01", 280, 0), ("1300", rep, 0, 280),
        ("1110", "T01", 20, 0), ("1300", rep, 0, 20),
    ])
    product, van = acc.seed.products[0], f"VAN:{rep}"
    assert moves(acc, kasha) == Counter([
        ("load", product, "WH:T01", van, 3), ("sale", product, van, "CUST", 3),
    ])


@pytest.mark.spec_question
def test_only_reviewer_or_admin_and_no_double_approval(acc):
    kasha = acc.save(acc.form())["id"]
    acc.rejected(acc.approve, kasha, role="entry")
    assert acc.row(kasha)[0] == "draft"
    assert journal_ids(acc, kasha) == []
    acc.approve(kasha)
    original = journal_ids(acc, kasha), moves(acc, kasha)
    acc.rejected(acc.approve, kasha)
    assert (journal_ids(acc, kasha), moves(acc, kasha)) == original


@pytest.mark.spec_question
def test_atomic_when_override_cannot_clear_other_block(acc):
    kasha = acc.save(acc.form(**{
        "f.r1.credit": "20",  # Missing customer, alongside the front/back mismatch.
    }))["id"]
    assert {f["code"] for f in acc.check(kasha) if f["level"] == "block"} == {
        "front_back", "credit_no_customer",
    }
    before = balances(acc)
    acc.rejected(acc.approve, kasha, reason="فرق تجريبي")
    assert acc.row(kasha)[0] == "draft"
    assert journal_ids(acc, kasha) == []
    assert moves(acc, kasha) == Counter()
    assert balances(acc) == before


def test_opening_uses_last_approved_kasha_for_same_rep(acc):
    first = acc.save(acc.form(**{"f.r1.cash": "200", "b.r5.count": "1"}))["id"]
    acc.approve(first)
    # Same day and product, but a different rep, with closing count 2.
    other = acc.save(acc.form(rep=1, **{"f.r1.cash": "100", "b.r5.count": "2"}))["id"]
    acc.approve(other)
    # Another draft must be ignored.
    acc.save(acc.form(**{"b.r5.count": "3"}))
    good = acc.save(acc.form(day=DAY2, **{"b.r5.open": "1", "b.r5.load": "2"}))["id"]
    bad = acc.save(acc.form(day=DAY2, **{"b.r5.open": "2", "b.r5.load": "1"}))["id"]
    assert not [f for f in acc.check(good) if f["code"] == "open_continuity"]
    flag, = [f for f in acc.check(bad) if f["code"] == "open_continuity"]
    assert flag["level"] == "warn"
    assert (flag["expected"], flag["actual"]) == (1, 2)


@pytest.mark.spec_question
def test_unapprove_reverses_preserves_and_allows_reapproval(acc):
    payload = full_form(acc)
    kasha = acc.save(payload)["id"]
    before = balances(acc)
    acc.approve(kasha)
    (original_id, _), = journal_ids(acc, kasha)
    original_lines = lines(acc, original_id)
    original_moves = moves(acc, kasha)
    approved = balances(acc)
    assert approved != before
    for role in ("entry", "reviewer"):
        acc.rejected(acc.unapprove, kasha, role=role)
    for reason in ("", None):
        acc.rejected(acc.unapprove, kasha, reason=reason)
    assert acc.row(kasha)[0] == "approved"
    assert balances(acc) == approved
    assert len(journal_ids(acc, kasha)) == 1
    assert moves(acc, kasha) == original_moves

    acc.unapprove(kasha)
    assert acc.row(kasha)[0] == "draft"
    assert balances(acc) == before
    reversal_id, = [j for j, _ in journal_ids(acc, kasha) if j != original_id]
    assert lines(acc, original_id) == original_lines
    assert lines(acc, reversal_id) == Counter({
        (code, party, cr, dr): n for (code, party, dr, cr), n in original_lines.items()
    })
    reversed_routes = Counter()
    for (_, product, source, target, qty), n in (moves(acc, kasha) - original_moves).items():
        reversed_routes[product, source, target, qty] += n
    assert original_moves <= moves(acc, kasha)
    assert reversed_routes == Counter({
        (product, target, source, qty): n for (_, product, source, target, qty), n in original_moves.items()
    })
    assert acc.save({**payload, "id": kasha, "f.vf2.v": "40"})["id"] == kasha
    acc.approve(kasha)
    assert acc.row(kasha)[0] == "approved"
    assert len(journal_ids(acc, kasha)) == 3
    assert balances(acc)[0][f"(1300,{acc.seed.reps[0]})"] == 10
    acc.db.execute("set constraints all immediate")


@pytest.mark.spec_question
def test_audit_who_when_what(acc):
    payload = acc.form()
    kasha = acc.save(payload)["id"]
    acc.save({**payload, "id": kasha})
    acc.approve(kasha)
    acc.unapprove(kasha)
    rows = acc.db.execute(
        "select action, user_id, at is not null from acc.audit where kasha_id = %s", (kasha,)
    ).fetchall()
    assert Counter(rows) == Counter([
        ("save", acc.seed.users["entry"], True), ("save", acc.seed.users["entry"], True),
        ("approve", acc.seed.users["reviewer"], True), ("unapprove", acc.seed.users["admin"], True),
    ])


@pytest.mark.spec_question
def test_deferred_constraint_rejects_unbalanced_journal(acc):
    kasha = acc.save(acc.form())["id"]
    acc.approve(kasha)
    (journal, _), = journal_ids(acc, kasha)
    with pytest.raises(psycopg.Error) as error, acc.db.transaction():
        cursor = acc.db.execute(
            "update acc.journal_line set credit = credit + 1 where journal_id = %s and account = '4100'",
            (journal,),
        )
        assert cursor.rowcount == 1
        acc.db.execute("set constraints all immediate")
    assert error.value.sqlstate in {"P0001", "23514"}


@pytest.mark.spec_question
@pytest.mark.parametrize(("debit", "credit"), [(1, 1), (0, -1)])
def test_invalid_journal_line_signs(acc, debit, credit):
    kasha = acc.save(acc.form())["id"]
    acc.approve(kasha)
    (journal, _), = journal_ids(acc, kasha)

    def update():
        acc.db.execute(
            "update acc.journal_line set debit = %s, credit = %s where journal_id = %s and account = '4100'",
            (debit, credit, journal),
        )

    acc.rejected(update)



@pytest.mark.spec_question
def test_atomic_on_failure_after_posting_has_started(acc):
    kasha = acc.save(acc.form())["id"]
    before = balances(acc)
    acc.db.execute("""
        create function acc.test_fail_after_posting() returns trigger language plpgsql as $$
        begin
            if exists (select 1 from acc.journal_line) and exists (select 1 from acc.stock_move) then
                raise exception 'synthetic posting failure' using errcode = 'P0002';
            end if;
            return new;
        end;
        $$
    """)
    for table in ("journal_line", "stock_move"):
        # Identifiers are selected from the fixed tuple above.
        acc.db.execute(
            f"create trigger test_fail_after_posting after insert on acc.{table} "
            "for each row execute function acc.test_fail_after_posting()"
        )
    with pytest.raises(psycopg.Error) as error, acc.db.transaction():
        acc.approve(kasha)
    assert error.value.sqlstate == "P0002"
    assert acc.row(kasha)[0] == "draft"
    assert not journal_ids(acc, kasha)
    assert not moves(acc, kasha)
    assert balances(acc) == before

