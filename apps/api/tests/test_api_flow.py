"""End-to-end API flow on synthetic data: upload CSV -> strategy -> backtest -> trades/analytics -> paper replay."""
import io

import pytest

from engine.tests.test_strategy_lookahead import synthetic_candles

CONFIG = {"require_secondary_agreement": False, "setup": {"min_wick_ratio": 0.2, "rejection_window": 3, "max_stop_atr": 8.0, "min_stop_atr": 0.2}}


def csv_bytes(seed=1, periods=6000):
    df = synthetic_candles(seed, periods)
    df = df.assign(timestamp=df["timestamp"].dt.strftime("%Y-%m-%dT%H:%M:%SZ"))
    return df.to_csv(index=False).encode()


@pytest.fixture
def loaded(client):
    r = client.post("/api/data/datasets", files={"file": ("x.csv", csv_bytes(), "text/csv")}, data={"symbol": "xauusd"})
    assert r.status_code == 201, r.text
    return client


@pytest.fixture
def strategy(loaded):
    r = loaded.post("/api/strategies", json={"name": "Test structure", "market": "XAUUSD", "config": CONFIG})
    assert r.status_code == 201, r.text
    return r.json()


def test_health_reports_live_trading_off(client):
    assert client.get("/health").json()["live_trading_enabled"] is False


def test_upload_reports_quality_and_lists(loaded):
    info = loaded.get("/api/data/datasets").json()
    assert len(info) == 1 and info[0]["symbol"] == "XAUUSD" and info[0]["timeframe"] == "15M" and info[0]["rows"] == 6000
    assert info[0]["quality"]["rows_rejected"] == 0
    preview = loaded.get("/api/data/datasets/XAUUSD/15M/csv/candles?limit=5").json()
    assert len(preview) == 5 and preview[0]["timestamp"].endswith("+00:00")


@pytest.mark.parametrize("content,symbol,fragment", [
    (b"", "XAUUSD", "empty"),
    (b"a,b\n1,2\n", "XAUUSD", ""),
    (b"time,open,high,low,close\n03/04/2026 10:00,1,2,0.5,1\n", "XAUUSD", ""),
])
def test_bad_uploads_are_rejected_cleanly(client, content, symbol, fragment):
    r = client.post("/api/data/datasets", files={"file": ("x.csv", content, "text/csv")}, data={"symbol": symbol})
    assert r.status_code == 422 and r.json()["error"] == "invalid_request" and fragment in r.json()["message"].lower()


def test_unsupported_market_and_bad_symbol(client):
    ok = {"file": ("x.csv", csv_bytes(periods=300), "text/csv")}
    assert client.post("/api/data/datasets", files=ok, data={"symbol": "ZZZZZ"}).status_code == 422
    r = client.post("/api/data/datasets", files={"file": ("x.csv", b"x", "text/csv")}, data={"symbol": "../../x"})
    assert r.status_code == 422 and r.json()["error"] == "validation_error"


def test_path_traversal_in_dataset_routes_is_harmless(loaded):
    r = loaded.get("/api/data/datasets/..%2F..%2Fetc/15M/csv")
    assert r.status_code in (404, 422)
    assert loaded.delete("/api/data/datasets/XAUUSD/15M/..%2F..").status_code in (404, 422)


def test_strategy_crud_and_validation(loaded):
    assert loaded.post("/api/strategies", json={"name": "", "market": "XAUUSD"}).status_code == 422
    assert loaded.post("/api/strategies", json={"name": "x", "market": "XAUUSD", "config": {"typo_setting": 1}}).status_code == 422
    assert loaded.post("/api/strategies", json={"name": "x", "market": "XAUUSD", "config": {"setup": {"rr": 1.0}}}).status_code == 422
    assert loaded.post("/api/strategies", json={"name": "x", "market": "NOPE1"}).status_code == 422
    s = loaded.post("/api/strategies", json={"name": "  ok  ", "market": "xauusd"}).json()
    assert s["name"] == "ok" and s["market"] == "XAUUSD" and s["version"] == 1
    p = loaded.patch(f"/api/strategies/{s['id']}", json={"config": {"setup": {"rr": 3.0}}}).json()
    assert p["version"] == 2 and p["config"]["setup"]["rr"] == 3.0
    assert loaded.patch(f"/api/strategies/{s['id']}", json={"config": {"setup": {"rr": 0.5}}}).status_code == 422
    assert loaded.delete(f"/api/strategies/{s['id']}").status_code == 204
    assert loaded.get(f"/api/strategies/{s['id']}").status_code == 404


def run_bt(c, strategy, **extra):
    return c.post("/api/backtests", json={"strategy_id": strategy["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}, **extra})


def test_backtest_run_store_and_trades(loaded, strategy):
    r = run_bt(loaded, strategy)
    assert r.status_code == 201, r.text
    bt = r.json()
    assert bt["status"] == "completed" and bt["result"]["metrics"]["total_trades"] >= 3
    assert bt["result"]["limitations"] and bt["strategy_version"] == 1
    again = loaded.get(f"/api/backtests/{bt['id']}").json()
    assert again["result"]["metrics"] == bt["result"]["metrics"]
    listing = loaded.get("/api/backtests").json()
    assert listing[0]["id"] == bt["id"] and "trades" not in listing[0].get("summary", {})
    trades = loaded.get("/api/trades", params={"backtest_id": bt["id"], "limit": 2}).json()
    assert trades["total"] == bt["result"]["metrics"]["total_trades"] and len(trades["items"]) == 2
    wins = loaded.get("/api/trades", params={"outcome": "win"}).json()
    assert all(t["pnl"] > 0 for t in wins["items"])
    an = loaded.get("/api/analytics/trades", params={"backtest_id": bt["id"]}).json()
    assert an["trade_count"] == trades["total"] and sum(x["trades"] for x in an["by_weekday"]) == trades["total"]
    assert loaded.delete(f"/api/backtests/{bt['id']}").status_code == 204
    assert loaded.get(f"/api/backtests/{bt['id']}").status_code == 404


def test_backtest_is_reproducible(loaded, strategy):
    a, b = run_bt(loaded, strategy).json(), run_bt(loaded, strategy).json()
    assert a["result"]["trades"] == b["result"]["trades"]


def test_backtest_date_range_and_errors(loaded, strategy):
    r = run_bt(loaded, strategy, start="2026-01-05", end="2026-01-20")
    assert r.status_code == 201 and r.json()["result"]["data_end"] < "2026-01-21"
    assert run_bt(loaded, strategy, start="2027-01-01").status_code == 422          # no candles in range
    assert run_bt(loaded, strategy, start="2026-02-01", end="2026-01-01").status_code == 422
    assert run_bt(loaded, strategy, start="not a date").status_code == 422
    assert loaded.post("/api/backtests", json={"strategy_id": "nope", "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}}).status_code == 404
    assert loaded.post("/api/backtests", json={"strategy_id": strategy["id"], "dataset": {"symbol": "EURUSD", "timeframe": "15M"}}).status_code == 404
    bad = loaded.post("/api/backtests", json={"strategy_id": strategy["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}, "settings": {"risk_pct": 50}})
    assert bad.status_code == 422 and bad.json()["error"] == "validation_error"


def test_strategy_timeframe_mismatch_is_reported(loaded):
    s = loaded.post("/api/strategies", json={"name": "five", "market": "XAUUSD", "config": {"exec_timeframe": "5M"}}).json()
    r = run_bt(loaded, s)
    assert r.status_code == 422 and "5M" in r.json()["message"]


def test_costs_and_risk_settings_change_results(loaded, strategy):
    free = run_bt(loaded, strategy, settings={"spread": 0, "slippage": 0, "commission_per_lot": 0}).json()["result"]["metrics"]["net_pnl"]
    costly = run_bt(loaded, strategy, settings={"spread": 1.0, "slippage": 0.5, "commission_per_lot": 20}).json()["result"]["metrics"]["net_pnl"]
    assert costly < free


def test_paper_replay_is_isolated_idempotent_and_consistent(loaded, strategy):
    body = {"name": "Replay", "strategy_id": strategy["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}}
    acc = loaded.post("/api/paper/accounts", json=body).json()
    assert acc["mode"] == "replay" and acc["live_orders"] is False
    first = loaded.post(f"/api/paper/accounts/{acc['id']}/run").json()
    n = len(first["trades"])
    assert n >= 3 and first["balance"] == pytest.approx(first["trades"][-1]["balance_after"])
    assert all(t["exit_reason"] != "end_of_data" for t in first["trades"])
    second = loaded.post(f"/api/paper/accounts/{acc['id']}/run").json()
    assert len(second["trades"]) == n, "running again without new candles must not add trades"
    # a full backtest and a one-shot paper replay agree on every trade that finished
    bt = run_bt(loaded, strategy).json()["result"]["trades"]
    finished = [t for t in bt if t["exit_reason"] != "end_of_data"]
    assert [(t["entry_time"], t["exit_time"], round(t["pnl"], 6)) for t in finished] == [(t["entry_time"], t["exit_time"], round(t["pnl"], 6)) for t in first["trades"]]
    listing = loaded.get("/api/paper/accounts").json()
    assert listing[0]["trade_count"] == n and "trades" not in listing[0]


def test_paper_replay_continues_when_more_data_arrives(loaded, strategy):
    loaded.post("/api/data/datasets", files={"file": ("x.csv", csv_bytes(periods=3000), "text/csv")}, data={"symbol": "XAUUSD"})   # replaces the dataset with a shorter one
    acc = loaded.post("/api/paper/accounts", json={"name": "R", "strategy_id": strategy["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}}).json()
    part = loaded.post(f"/api/paper/accounts/{acc['id']}/run").json()
    loaded.post("/api/data/datasets", files={"file": ("x.csv", csv_bytes(periods=6000), "text/csv")}, data={"symbol": "XAUUSD"})   # same series, now longer
    full = loaded.post(f"/api/paper/accounts/{acc['id']}/run").json()
    assert len(full["trades"]) > len(part["trades"])
    assert full["trades"][: len(part["trades"])] == part["trades"], "earlier paper trades must never change"
    per_day = {}
    for t in full["trades"]:
        per_day[t["entry_time"][:10]] = per_day.get(t["entry_time"][:10], 0) + 1
    assert max(per_day.values()) <= 2


def test_watchlists(client):
    w = client.post("/api/watchlists", json={"name": "Core", "symbols": ["xauusd", "EURUSD", "xauusd"]}).json()
    assert w["symbols"] == ["XAUUSD", "EURUSD"]
    assert client.post("/api/watchlists", json={"name": "Bad", "symbols": ["FAKE"]}).status_code == 422
    assert client.put(f"/api/watchlists/{w['id']}", json={"name": "Core2", "symbols": ["BTCUSD"]}).json()["symbols"] == ["BTCUSD"]
    assert client.delete(f"/api/watchlists/{w['id']}").status_code == 204
    assert client.get("/api/watchlists").json() == []


def test_cross_user_isolation_for_data_backtests_paper(tmp_path):
    import time, jwt
    from tests.api_helpers import make_client
    c, s, _ = make_client(tmp_path)
    s.auth_mode, s.supabase_jwt_secret = "jwt", "k" * 40
    def h(sub): return {"Authorization": "Bearer " + jwt.encode({"sub": sub, "aud": "authenticated", "exp": int(time.time()) + 60}, "k" * 40, algorithm="HS256")}
    a, b = h("aaaaaaaa-0000-0000-0000-000000000001"), h("bbbbbbbb-0000-0000-0000-000000000002")
    assert c.post("/api/data/datasets", files={"file": ("x.csv", csv_bytes(), "text/csv")}, data={"symbol": "XAUUSD"}, headers=a).status_code == 201
    st = c.post("/api/strategies", json={"name": "s", "market": "XAUUSD", "config": CONFIG}, headers=a).json()
    bt = c.post("/api/backtests", json={"strategy_id": st["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}}, headers=a).json()
    pa = c.post("/api/paper/accounts", json={"name": "p", "strategy_id": st["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}}, headers=a).json()
    assert c.get("/api/data/datasets", headers=b).json() == []
    assert c.get(f"/api/backtests/{bt['id']}", headers=b).status_code == 404
    assert c.get(f"/api/paper/accounts/{pa['id']}", headers=b).status_code == 404
    assert c.post(f"/api/paper/accounts/{pa['id']}/run", headers=b).status_code == 404
    assert c.get("/api/trades", headers=b).json()["total"] == 0
    assert c.post("/api/backtests", json={"strategy_id": st["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}}, headers=b).status_code == 404
    assert c.get("/api/analytics/trades", params={"backtest_id": bt["id"]}, headers=b).status_code == 404


def test_errors_do_not_leak_internals_or_secrets(client):
    r = client.get("/api/nothing-here")
    assert r.status_code == 404
    text = client.get("/api/strategies/zzz").text
    assert "Traceback" not in text and "/home/" not in text
    assert "service_role" not in client.get("/health").text.lower()


def test_optimisation_endpoint(loaded, strategy):
    body = {"strategy_id": strategy["id"], "dataset": {"symbol": "XAUUSD", "timeframe": "15M"}, "grid": {"setup.rr": [2.0, 3.0]}, "min_trades": 3}
    r = loaded.post("/api/optimisations", json=body)
    assert r.status_code == 201, r.text
    res = r.json()["result"]
    assert res["train_period"][1] < res["test_period"][0] and res["warnings"]
    assert loaded.get(f"/api/optimisations/{r.json()['id']}").status_code == 200
    assert "result" not in loaded.get("/api/optimisations").json()[0]
    assert loaded.post("/api/optimisations", json={**body, "grid": {"live_trading_enabled": [True]}}).status_code == 422
    assert loaded.post("/api/optimisations", json={**body, "grid": {}}).status_code == 422
    assert loaded.post("/api/optimisations", json={**body, "strategy_id": "nope"}).status_code == 404
