"""Paper trading = REPLAY paper trading in this version.

A paper account walks forward through STORED candles using the same strategy and the same trade simulator as the
backtester. There is no live price feed and no broker connection, so it cannot place real orders by construction.
Each run only looks at signals confirmed after the account's cursor, so running again without new candles does nothing.
"""
import pandas as pd
from fastapi import APIRouter, Depends

from app.repositories.json_store import UserSpace, new_id, now_iso
from app.schemas.api import BacktestSettings, DatasetRef, PaperAccountIn
from app.services.context import get_space
from app.services.runs import bad_request, build_strategy, engine_config, load_candles, not_found, parse_time
from engine.backtest import simulate
from engine.data.timeframes import timeframe_delta
from engine.errors import AuraError
from engine.markets import get_market
from engine.strategies import prepare_data

router = APIRouter(prefix="/api/paper", tags=["paper trading (replay)"])
ONE_SECOND = pd.Timedelta(seconds=1)


def _public(a: dict) -> dict:
    return {**a, "mode": "replay", "live_orders": False}


@router.post("/accounts", status_code=201)
def create_account(body: PaperAccountIn, space: UserSpace = Depends(get_space)):
    strategy = space.collection("strategies").get(body.strategy_id)
    if not strategy:
        raise not_found("Strategy")
    build_strategy(strategy, body.dataset.timeframe)          # fail early if the strategy and dataset do not match
    start_after = parse_time(body.start_after, "start_after")
    try:
        space.candles.info(body.dataset.symbol, body.dataset.timeframe, body.dataset.source)
    except AuraError as exc:
        raise not_found("That dataset") from exc
    record = {"id": new_id(), "name": body.name.strip(), "strategy_id": strategy["id"], "strategy_name": strategy["name"], "dataset": body.dataset.model_dump(),
              "settings": body.settings.model_dump(), "initial_balance": body.settings.initial_balance, "balance": body.settings.initial_balance,
              "cursor": start_after.isoformat() if start_after is not None else None, "trades": [], "runs": [], "created_at": now_iso()}
    return _public(space.collection("paper_accounts").put(record))


@router.get("/accounts")
def list_accounts(space: UserSpace = Depends(get_space)):
    return [_public({k: v for k, v in a.items() if k != "trades"} | {"trade_count": len(a["trades"])}) for a in space.collection("paper_accounts").list()]


@router.get("/accounts/{account_id}")
def get_account(account_id: str, space: UserSpace = Depends(get_space)):
    account = space.collection("paper_accounts").get(account_id)
    if not account:
        raise not_found("Paper account")
    return _public(account)


@router.post("/accounts/{account_id}/run")
def run_account(account_id: str, space: UserSpace = Depends(get_space)):
    col = space.collection("paper_accounts")
    account = col.get(account_id)
    if not account:
        raise not_found("Paper account")
    strategy = space.collection("strategies").get(account["strategy_id"])
    if not strategy:
        raise not_found("The account's strategy")
    ref = DatasetRef(**account["dataset"])
    candles = load_candles(space, ref)
    tf = ref.timeframe
    engine = build_strategy(strategy, tf)
    data = prepare_data(candles, tf, engine.required_higher_timeframes())
    signals = engine.generate_signals(data).signals
    cursor = pd.Timestamp(account["cursor"]) if account["cursor"] else None
    if cursor is not None:
        signals = [s for s in signals if s.signal_time > cursor]
    settings = BacktestSettings(**{**account["settings"], "initial_balance": account["balance"]})
    day_counts: dict[str, int] = {}
    for t in account["trades"]:
        day_counts[t["entry_time"][:10]] = day_counts.get(t["entry_time"][:10], 0) + 1
    market = get_market(ref.symbol)
    trades, skipped, _ = simulate(data.exec, tf, signals, market, engine_config(settings), day_counts=day_counts)

    last_close = data.exec["timestamp"].iloc[-1] + timeframe_delta(tf)
    new_cursor = last_close - ONE_SECOND
    unfinished = [t for t in trades if t.exit_reason == "end_of_data"]
    if unfinished:      # the trade has not finished in the stored data: leave it for a later run instead of closing it artificially
        new_cursor = min(new_cursor, pd.Timestamp(unfinished[0].signal_time) - ONE_SECOND)
        trades = [t for t in trades if t.exit_reason != "end_of_data"]
    start_no = len(account["trades"])
    added = []
    for i, t in enumerate(trades, 1):
        d = t.to_dict()
        d["id"] = start_no + i
        added.append(d)
    account["trades"] += added
    if added:
        account["balance"] = added[-1]["balance_after"]
    account["cursor"] = new_cursor.isoformat()
    account["runs"].append({"at": now_iso(), "new_trades": len(added), "skipped_signals": len(skipped), "unfinished_trade_waiting": bool(unfinished), "data_end": last_close.isoformat()})
    col.put(account)
    return _public(account)


@router.delete("/accounts/{account_id}", status_code=204)
def delete_account(account_id: str, space: UserSpace = Depends(get_space)):
    if not space.collection("paper_accounts").delete(account_id):
        raise not_found("Paper account")
