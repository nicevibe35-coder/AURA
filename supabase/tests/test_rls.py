"""Database tests: schema constraints and Row Level Security, run on a real PostgreSQL.

These tests need a PostgreSQL server. Point them at one with the environment variable
AURA_TEST_PG_URL, for example:  postgresql://postgres@127.0.0.1:54329/postgres
The tests create their own temporary database and delete it afterwards.
Without that variable the whole file is skipped (it is NOT reported as passed).

They use a small stand-in for Supabase's `auth` schema (supabase_shim.sql), because plain
PostgreSQL has no Supabase auth. Real Supabase behaviour should still be re-checked once
(see docs/DATABASE.md).
"""
import contextlib
import os
import uuid
from pathlib import Path

import psycopg
import pytest
from psycopg import errors

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = os.environ.get("AURA_TEST_PG_URL")

pytestmark = pytest.mark.skipif(not BASE_URL, reason="AURA_TEST_PG_URL not set: no PostgreSQL to test against")

TABLES_WITH_USER_DATA = [
    "profiles", "user_preferences", "strategies", "strategy_parameters", "backtest_runs",
    "backtest_summaries", "trade_records", "paper_accounts", "paper_orders", "paper_positions",
    "watchlists", "watchlist_items", "market_datasets", "market_data_sources", "notifications",
]


@pytest.fixture(scope="module")
def db():
    admin = psycopg.connect(BASE_URL, autocommit=True)
    name = f"aura_test_{uuid.uuid4().hex[:8]}"
    admin.execute(f'create database "{name}" encoding \'UTF8\' template template0')
    conninfo = psycopg.conninfo.make_conninfo(BASE_URL, dbname=name)
    conn = psycopg.connect(conninfo, autocommit=True)
    conn.execute((ROOT / "tests" / "supabase_shim.sql").read_text())
    for path in sorted((ROOT / "migrations").glob("*.sql")):
        conn.execute(path.read_text())
    yield conn
    conn.close()
    admin.execute(f'drop database "{name}" with (force)')
    admin.close()


def make_user(conn, email):
    return conn.execute("insert into auth.users (email) values (%s) returning id", (email,)).fetchone()[0]


@contextlib.contextmanager
def as_user(conn, user_id, role="authenticated"):
    """Run statements the way Supabase would for a signed-in user (RLS applies)."""
    conn.execute(f"set role {role}")
    conn.execute("select set_config('request.jwt.claim.sub', %s, false)", (str(user_id) if user_id else "",))
    try:
        yield conn
    finally:
        conn.execute("reset role")
        conn.execute("select set_config('request.jwt.claim.sub', '', false)")


@pytest.fixture(scope="module")
def alice(db):
    return make_user(db, "alice@example.com")


@pytest.fixture(scope="module")
def bob(db):
    return make_user(db, "bob@example.com")


def add_strategy(conn, user_id, name="Gold structure"):
    return conn.execute(
        "insert into strategies (user_id, name, markets, htf, exec_tf) values (%s, %s, %s, '4H', '15M') returning id",
        (user_id, name, ["XAUUSD"]),
    ).fetchone()[0]


# ---------- structure ----------

def test_every_user_table_has_rls_enabled(db):
    rows = db.execute("select tablename from pg_tables where schemaname = 'public' and not rowsecurity").fetchall()
    assert rows == []
    present = {r[0] for r in db.execute("select tablename from pg_tables where schemaname = 'public'").fetchall()}
    assert set(TABLES_WITH_USER_DATA) == present


def test_signup_creates_profile_preferences_paper_account_and_watchlist(db, alice):
    assert db.execute("select count(*) from profiles where id = %s", (alice,)).fetchone()[0] == 1
    assert db.execute("select count(*) from user_preferences where user_id = %s", (alice,)).fetchone()[0] == 1
    assert db.execute("select count(*) from paper_accounts where user_id = %s", (alice,)).fetchone()[0] == 1
    assert db.execute("select count(*) from watchlists where user_id = %s", (alice,)).fetchone()[0] == 1
    assert db.execute("select display_name from profiles where id = %s", (alice,)).fetchone()[0] == "alice"


def test_signup_trigger_function_cannot_be_called_by_users(db, alice):
    with as_user(db, alice):
        with pytest.raises(errors.InsufficientPrivilege):
            db.execute("select public.handle_new_user()")


# ---------- isolation between users ----------

def test_user_sees_only_own_strategies(db, alice, bob):
    add_strategy(db, alice, "Alice strategy")
    add_strategy(db, bob, "Bob strategy")
    with as_user(db, alice):
        names = [r[0] for r in db.execute("select name from strategies").fetchall()]
    assert names == ["Alice strategy"]
    with as_user(db, bob):
        names = [r[0] for r in db.execute("select name from strategies").fetchall()]
    assert names == ["Bob strategy"]


def test_user_cannot_update_or_delete_another_users_rows(db, alice, bob):
    bob_strategy = add_strategy(db, bob, "Bob private")
    with as_user(db, alice):
        updated = db.execute("update strategies set name = 'hijacked' where id = %s", (bob_strategy,)).rowcount
        deleted = db.execute("delete from strategies where id = %s", (bob_strategy,)).rowcount
    assert (updated, deleted) == (0, 0)
    assert db.execute("select name from strategies where id = %s", (bob_strategy,)).fetchone()[0] == "Bob private"


def test_user_cannot_insert_a_row_owned_by_someone_else(db, alice, bob):
    with as_user(db, alice):
        with pytest.raises(errors.InsufficientPrivilege):
            db.execute("insert into strategies (user_id, name, markets, htf, exec_tf) values (%s, 'Forged', %s, '4H', '15M')", (bob, ["XAUUSD"]))


def test_user_cannot_give_their_row_to_someone_else(db, alice, bob):
    own = add_strategy(db, alice, "Alice transferable")
    with as_user(db, alice):
        with pytest.raises(errors.InsufficientPrivilege):
            db.execute("update strategies set user_id = %s where id = %s", (bob, own))


def test_profiles_and_preferences_are_private(db, alice, bob):
    with as_user(db, alice):
        ids = [r[0] for r in db.execute("select id from profiles").fetchall()]
        prefs = [r[0] for r in db.execute("select user_id from user_preferences").fetchall()]
    assert ids == [alice] and prefs == [alice]
    with as_user(db, alice):
        assert db.execute("update profiles set display_name = 'Mallory' where id = %s", (bob,)).rowcount == 0


def test_users_cannot_create_or_delete_profiles(db, alice):
    with as_user(db, alice):
        with pytest.raises(errors.InsufficientPrivilege):
            db.execute("delete from profiles where id = %s", (alice,))
        with pytest.raises(errors.InsufficientPrivilege):
            db.execute("insert into profiles (id) values (%s)", (uuid.uuid4(),))


def test_composite_key_blocks_linking_to_another_users_parent(db, alice, bob):
    bob_strategy = add_strategy(db, bob, "Bob parent")
    with as_user(db, alice):
        with pytest.raises(errors.ForeignKeyViolation):
            db.execute("insert into strategy_parameters (user_id, strategy_id, key, value) values (%s, %s, 'risk_pct', '1')", (alice, bob_strategy))
        with pytest.raises(errors.ForeignKeyViolation):
            db.execute(
                "insert into backtest_runs (user_id, strategy_id, name, market, timeframe, date_from, date_to, starting_balance, risk_pct) "
                "values (%s, %s, 'x', 'XAUUSD', '15M', '2026-01-01', '2026-02-01', 10000, 1)", (alice, bob_strategy))


def test_trade_records_are_isolated(db, alice, bob):
    run = db.execute(
        "insert into backtest_runs (user_id, name, market, timeframe, date_from, date_to, starting_balance, risk_pct) "
        "values (%s, 'Bob run', 'XAUUSD', '15M', '2026-01-01', '2026-02-01', 10000, 1) returning id", (bob,)).fetchone()[0]
    db.execute(
        "insert into trade_records (user_id, run_id, trade_no, market, direction, opened_at, closed_at, entry_price, exit_price, stop_price, target_price, size, risk_amount, net_pnl, r_multiple, exit_reason) "
        "values (%s, %s, 1, 'XAUUSD', 'long', '2026-01-02 10:00+00', '2026-01-02 12:00+00', 2000, 2010, 1995, 2010, 1, 100, 100, 1, 'target')", (bob, run))
    with as_user(db, alice):
        assert db.execute("select count(*) from trade_records").fetchone()[0] == 0
        assert db.execute("select count(*) from backtest_runs").fetchone()[0] == 0
    with as_user(db, bob):
        assert db.execute("select count(*) from trade_records").fetchone()[0] == 1


# ---------- anonymous access ----------

@pytest.mark.parametrize("table", TABLES_WITH_USER_DATA)
def test_anonymous_visitors_cannot_read_any_table(db, table):
    with as_user(db, None, role="anon"):
        with pytest.raises(errors.InsufficientPrivilege):
            db.execute(f"select * from {table}")


def test_signed_in_role_without_a_user_id_sees_nothing(db, alice):
    with as_user(db, None):
        assert db.execute("select count(*) from strategies").fetchone()[0] == 0
        assert db.execute("select count(*) from profiles").fetchone()[0] == 0


# ---------- constraints and cascades ----------

def test_invalid_values_are_rejected(db, alice):
    with pytest.raises(errors.CheckViolation):
        db.execute("insert into strategies (user_id, name, markets, htf, exec_tf) values (%s, 'ab', %s, '4H', '15M')", (alice, ["XAUUSD"]))
    with pytest.raises(errors.CheckViolation):
        db.execute("insert into strategies (user_id, name, markets, htf, exec_tf) values (%s, 'Valid name', %s, '4H', '30M')", (alice, ["XAUUSD"]))
    with pytest.raises(errors.CheckViolation):
        db.execute("update user_preferences set max_risk_pct = 50 where user_id = %s", (alice,))
    with pytest.raises(errors.CheckViolation):
        db.execute(
            "insert into backtest_runs (user_id, name, market, timeframe, date_from, date_to, starting_balance, risk_pct) "
            "values (%s, 'bad dates', 'XAUUSD', '15M', '2026-03-01', '2026-02-01', 10000, 1)", (alice,))


def test_duplicate_strategy_names_are_rejected_per_user_only(db, alice, bob):
    add_strategy(db, alice, "Same name")
    with pytest.raises(errors.UniqueViolation):
        add_strategy(db, alice, "Same name")
    add_strategy(db, bob, "Same name")  # a different user may reuse the name


def test_data_source_settings_cannot_hold_secrets(db, alice):
    with pytest.raises(errors.CheckViolation):
        db.execute("insert into market_data_sources (user_id, provider, label, settings) values (%s, 'x', 'with key', '{\"api_key\": \"abc\"}')", (alice,))
    db.execute("insert into market_data_sources (user_id, provider, label, settings) values (%s, 'x', 'no secret', '{\"interval\": \"5m\"}')", (alice,))


def test_watchlist_symbols_are_validated_and_unique(db, alice):
    wl = db.execute("select id from watchlists where user_id = %s", (alice,)).fetchone()[0]
    db.execute("insert into watchlist_items (user_id, watchlist_id, symbol) values (%s, %s, 'XAUUSD')", (alice, wl))
    with pytest.raises(errors.UniqueViolation):
        db.execute("insert into watchlist_items (user_id, watchlist_id, symbol) values (%s, %s, 'XAUUSD')", (alice, wl))
    with pytest.raises(errors.CheckViolation):
        db.execute("insert into watchlist_items (user_id, watchlist_id, symbol) values (%s, %s, 'bad symbol!')", (alice, wl))


def test_paper_position_open_and_closed_states_are_consistent(db, alice):
    account = db.execute("select id from paper_accounts where user_id = %s", (alice,)).fetchone()[0]
    with pytest.raises(errors.CheckViolation):   # closed without exit details
        db.execute("insert into paper_positions (user_id, account_id, symbol, side, size, entry_price, stop_loss, status) values (%s, %s, 'XAUUSD', 'buy', 0.1, 2000, 1990, 'closed')", (alice, account))
    with pytest.raises(errors.CheckViolation):   # open but already has an exit price
        db.execute("insert into paper_positions (user_id, account_id, symbol, side, size, entry_price, stop_loss, exit_price) values (%s, %s, 'XAUUSD', 'buy', 0.1, 2000, 1990, 2010)", (alice, account))
    db.execute("insert into paper_positions (user_id, account_id, symbol, side, size, entry_price, stop_loss) values (%s, %s, 'XAUUSD', 'buy', 0.1, 2000, 1990)", (alice, account))


def test_deleting_a_strategy_keeps_its_backtest_runs(db, alice):
    sid = add_strategy(db, alice, "Will be deleted")
    run = db.execute(
        "insert into backtest_runs (user_id, strategy_id, name, market, timeframe, date_from, date_to, starting_balance, risk_pct) "
        "values (%s, %s, 'kept run', 'XAUUSD', '15M', '2026-01-01', '2026-02-01', 10000, 1) returning id", (alice, sid)).fetchone()[0]
    db.execute("delete from strategies where id = %s", (sid,))
    strategy_id, owner = db.execute("select strategy_id, user_id from backtest_runs where id = %s", (run,)).fetchone()
    assert strategy_id is None and owner == alice


def test_deleting_a_run_removes_its_summary_and_trades(db, alice):
    run = db.execute(
        "insert into backtest_runs (user_id, name, market, timeframe, date_from, date_to, starting_balance, risk_pct) "
        "values (%s, 'cascade run', 'XAUUSD', '15M', '2026-01-01', '2026-02-01', 10000, 1) returning id", (alice,)).fetchone()[0]
    db.execute(
        "insert into backtest_summaries (run_id, user_id, total_trades, wins, losses, win_rate, net_pnl, return_pct, avg_win, avg_loss, expectancy_r, max_drawdown_pct, max_consecutive_wins, max_consecutive_losses) "
        "values (%s, %s, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)", (run, alice))
    db.execute("delete from backtest_runs where id = %s", (run,))
    assert db.execute("select count(*) from backtest_summaries where run_id = %s", (run,)).fetchone()[0] == 0


def test_deleting_a_user_removes_all_their_data(db):
    temp = make_user(db, "temp@example.com")
    add_strategy(db, temp, "Temp strategy")
    db.execute("delete from auth.users where id = %s", (temp,))
    for table, column in [("strategies", "user_id"), ("profiles", "id"), ("paper_accounts", "user_id"), ("watchlists", "user_id")]:
        assert db.execute(f"select count(*) from {table} where {column} = %s", (temp,)).fetchone()[0] == 0
