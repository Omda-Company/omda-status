import json
import os
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from psycopg.types.json import Jsonb, set_json_loads

PROJECT = Path(__file__).resolve().parents[2]
MIGRATION = PROJECT / "supabase" / "migrations" / "002_acc.sql"
DAY1 = date(2098, 1, 18)
DAY2 = date(2098, 1, 19)
PRODUCT_ALIASES = ("صـنف أ١", "صنف إ٢", "صنف آ٣", "٤٠ جرام", "صنف ء٥")
CUSTOMER_ALIAS = "عَمـيل إختبار ١"


def pytest_configure(config):
    config.addinivalue_line("markers", "spec_question: interpretation documented in tests/acc/README.md")


def database_url():
    if value := os.environ.get("OMDA_DB_URL"):
        return value
    dotenv = PROJECT.parent / ".env"
    if dotenv.is_file():
        for line in dotenv.read_text(encoding="utf-8-sig").splitlines():
            key, _, value = line.strip().removeprefix("export ").partition("=")
            if key.strip() == "OMDA_DB_URL":
                value = value.strip()
                if value[:1] in ("'", '"'):
                    value = value[1:value.index(value[0], 1)] if value[0] in value[1:] else ""
                else:
                    value = value.split(" #", 1)[0].rstrip()
                return value
    return None


@pytest.fixture
def db():
    if not MIGRATION.is_file():
        pytest.skip("002_acc.sql is not available yet")
    url = database_url()
    if not url:
        pytest.skip("OMDA_DB_URL is not configured")
    try:
        conn = psycopg.connect(url, autocommit=False, connect_timeout=5)
    except (psycopg.Error, ValueError):
        raise pytest.fail.Exception("Could not connect to the accounting test database", pytrace=False) from None

    try:
        set_json_loads(lambda data: json.loads(data, parse_float=Decimal), conn)
        conn.execute("set local lock_timeout = '3s'")
        conn.execute("set local statement_timeout = '20s'")
        # Existing sequences can advance even if their surrounding transaction rolls back.
        if conn.execute("select to_regnamespace('acc') is not null").fetchone()[0]:
            pytest.fail("acc already exists. Use a database without the accounting schema.", pytrace=False)
        try:
            conn.execute(
                "select set_config('acc_test.migration', %s, true)",
                (MIGRATION.read_text(encoding="utf-8-sig"),),
            )
            # Dynamic SQL inside this explicit transaction cannot issue transaction control.
            conn.execute("do $guard$ begin execute current_setting('acc_test.migration'); end; $guard$")
        except psycopg.Error as error:
            raise pytest.fail.Exception(
                f"Accounting migration failed inside rollback transaction ({error.sqlstate})", pytrace=False
            ) from None
        conn.execute("select set_config('acc_test.migration', '', true)")
        yield conn
    finally:
        try:
            conn.rollback()
        finally:
            conn.close()


def insert(conn, table, **fields):
    query = sql.SQL("insert into acc.{} ({}) values ({}) returning id").format(
        sql.Identifier(table),
        sql.SQL(", ").join(map(sql.Identifier, fields)),
        sql.SQL(", ").join(sql.Placeholder() for _ in fields),
    )
    return conn.execute(query, tuple(fields.values())).fetchone()[0]


@dataclass
class Seed:
    reps: tuple
    products: tuple
    customers: tuple
    users: dict


@pytest.fixture
def seed(db):
    for branch, name in (("T01", "فرع تجريبي أ"), ("T02", "فرع تجريبي ب")):
        db.execute("insert into acc.branch (code, name) values (%s, %s)", (branch, name))
    reps = tuple(
        insert(db, "rep", name=f"مندوب تجريبي {i}", branch_code=branch, active=True)
        for i, branch in enumerate(("T01", "T01", "T02"), 1)
    )
    names = ("صنف أ", "صنف ب", "صنف ج", "صنف د", "صنف هـ")
    products = tuple(
        insert(db, "product", name=name, default_price=i * 100, sort=i)
        for i, name in enumerate(names, 1)
    )
    customers = tuple(
        insert(db, "customer", name=f"عميل تجريبي {i}", branch_code=branch, rep_id=rep)
        for i, (branch, rep) in enumerate(
            [(branch, rep) for branch, rep in zip(("T01", "T01", "T02"), reps) for _ in range(2)], 1
        )
    )
    for alias, product in zip(PRODUCT_ALIASES, products):
        db.execute("insert into acc.product_alias (alias, product_id) values (acc.norm(%s), %s)", (alias, product))
    db.execute(
        "insert into acc.customer_alias (alias, customer_id) values (acc.norm(%s), %s)",
        (CUSTOMER_ALIAS, customers[0]),
    )
    db.execute(
        "insert into acc.customer_alias (alias, customer_id) values (acc.norm(%s), %s)",
        ("عميل إضافـي ٢", customers[1]),
    )
    # A public bcrypt test vector. It is never used to authenticate.
    test_hash = "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQYfH8dWBewWoGlWlBI6nDLha"
    users = {
        role: insert(db, "app_user", name=f"مستخدم تجريبي {i}", role=role, active=True, pass_hash=test_hash)
        for i, role in enumerate(("entry", "reviewer", "admin"), 1)
    }
    return Seed(reps, products, customers, users)


class Accounting:
    def __init__(self, conn, seed):
        self.db = conn
        self.seed = seed

    def call(self, name, *args):
        query = sql.SQL("select to_jsonb(r) from public.{}({}) as r").format(
            sql.Identifier(f"acc_{name}"), sql.SQL(", ").join(sql.Placeholder() for _ in args)
        )
        rows = [row[0] for row in self.db.execute(query, args)]
        if len(rows) == 1:
            row = rows[0]
            # A scalar JSON/JSONB result is wrapped by PostgreSQL under the function name.
            if isinstance(row, list):
                return row
            if isinstance(row, dict) and set(row) == {f"acc_{name}"}:
                value = row[f"acc_{name}"]
                return value if isinstance(value, list) else [value]
        return rows

    def form(self, *, rep=0, day=DAY1, **changes):
        payload = {
            "f.serial": str(uuid4().int % 10**10),
            "rep_id": self.seed.reps[rep],
            "day": day.isoformat(),
            "f.r1.name": "عميل نقدي تجريبي",
            "f.r1.cash": "300",
            "b.r5.name": PRODUCT_ALIASES[0],
            "b.r5.open": "0",
            "b.r5.load": "3",
            "b.r5.count": "0",
            "b.r5.price": "100",
        }
        payload.update(changes)
        return payload

    def save(self, payload, role="entry"):
        result = self.call("kasha_save", Jsonb(payload, dumps=lambda value: json.dumps(value, default=str)), self.seed.users[role])
        if isinstance(result, list):
            assert len(result) == 1
            result = result[0]
        assert result["id"]
        return result

    def check(self, kasha):
        return self.call("kasha_check", kasha)

    def approve(self, kasha, role="reviewer", reason=None):
        args = (kasha, self.seed.users[role])
        return self.call("kasha_approve", *args) if reason is None else self.call("kasha_approve", *args, reason)

    def unapprove(self, kasha, role="admin", reason="تصحيح تجريبي"):
        return self.call("kasha_unapprove", kasha, self.seed.users[role], reason)

    def row(self, kasha):
        # العقد: أعمدة acc.kasha = المكتوب في الورقة، والمشتق من acc.kasha_totals
        return self.db.execute(
            "select status, (t->>'goods')::numeric, (t->>'discount')::numeric, (t->>'net')::numeric "
            "from acc.kasha, acc.kasha_totals(id) t where id = %s", (kasha,)
        ).fetchone()

    def rejected(self, operation, *args, **kwargs):
        # The outer transaction is already active. This creates only a savepoint.
        with pytest.raises(psycopg.Error) as error, self.db.transaction():
            operation(*args, **kwargs)
        assert error.value.sqlstate in {
            "P0001", "22023", "23502", "23503", "23505", "23514", "42501", "55000",
        }


@pytest.fixture
def acc(db, seed):
    return Accounting(db, seed)
