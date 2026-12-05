def test_all_public_accounting_functions_are_service_role_only(db):
    rows = db.execute("""
        select p.proname, p.prosecdef, p.proconfig,
               has_function_privilege('anon', p.oid, 'EXECUTE'),
               has_function_privilege('authenticated', p.oid, 'EXECUTE'),
               has_function_privilege('service_role', p.oid, 'EXECUTE')
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and starts_with(p.proname, 'acc_')
    """).fetchall()
    assert {row[0] for row in rows} >= {
        "acc_kasha_save", "acc_kasha_check", "acc_kasha_approve", "acc_kasha_unapprove",
        "acc_report_day", "acc_report_treasury", "acc_report_customer", "acc_report_receivables",
        "acc_report_rep", "acc_report_sales", "acc_report_trial_balance",
    }
    for name, definer, config, anon, authenticated, service in rows:
        assert (definer, anon, authenticated, service) == (True, False, False, True), name
        assert any(value in ("search_path=", 'search_path=""') for value in config or ()), name
    for role in ("anon", "authenticated"):
        assert db.execute("select has_schema_privilege(%s, 'acc', 'USAGE')", (role,)).fetchone() == (False,)


def test_account_codes(db):
    rows = db.execute("select code::text from acc.account").fetchall()
    assert {row[0] for row in rows} == {"1100", "1110", "1200", "1300", "1490", "4100", "4190"}


def test_approve_as_service_role_survives_commit_time_checks(acc):
    # اتمسك في أول تجربة حقيقية (2026-12-05): فحص توازن القيد مؤجل لوقت الـ commit، فبيشتغل بصلاحية
    # service_role (مش صلاحية الدالة). لو مش security definer، الاعتماد من الموقع بيقع بـ 42501.
    kasha = acc.save(acc.form())["id"]
    acc.db.execute("set local role service_role")
    acc.approve(kasha)
    acc.db.execute("set constraints all immediate")
    acc.db.execute("reset role")
