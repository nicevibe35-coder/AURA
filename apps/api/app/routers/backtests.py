import logging

from fastapi import APIRouter, Depends, Query

from app.repositories.json_store import UserSpace, new_id, now_iso
from app.schemas.api import BacktestIn
from app.services.context import get_space
from app.services.runs import bad_request, build_strategy, engine_config, load_candles, not_found, parse_time
from engine.backtest import run_backtest
from engine.errors import AuraError

logger = logging.getLogger("aura.backtests")
router = APIRouter(prefix="/api/backtests", tags=["backtests"])

SUMMARY_KEYS = ("symbol", "exec_timeframe", "strategy", "data_start", "data_end", "candle_count")


@router.post("", status_code=201)
def create_backtest(body: BacktestIn, space: UserSpace = Depends(get_space)):
    """Runs the backtest immediately (synchronously) and stores the full result. Background jobs are not implemented."""
    strategy = space.collection("strategies").get(body.strategy_id)
    if not strategy:
        raise not_found("Strategy")
    start, end = parse_time(body.start, "start"), parse_time(body.end, "end")
    if start is not None and end is not None and start >= end:
        raise bad_request("start must be before end.")
    candles = load_candles(space, body.dataset, start, end)
    engine = build_strategy(strategy, body.dataset.timeframe)
    record = {"id": new_id(), "created_at": now_iso(), "strategy_id": strategy["id"], "strategy_name": strategy["name"], "strategy_version": strategy["version"],
              "dataset": body.dataset.model_dump(), "requested_start": body.start, "requested_end": body.end}
    try:
        result = run_backtest(candles, body.dataset.timeframe, engine, body.dataset.symbol, engine_config(body.settings))
        record.update(status="completed", result=result.to_dict(), error=None)
    except AuraError as exc:
        record.update(status="failed", result=None, error=str(exc))
    except Exception:
        logger.exception("Backtest crashed")
        record.update(status="failed", result=None, error="The backtest failed unexpectedly. Details are in the server log.")
    space.collection("backtests").put(record)
    return record


@router.get("")
def list_backtests(space: UserSpace = Depends(get_space)):
    out = []
    for r in space.collection("backtests").list():
        item = {k: r[k] for k in ("id", "created_at", "strategy_id", "strategy_name", "strategy_version", "dataset", "status", "error")}
        if r.get("result"):
            item["summary"] = {k: r["result"][k] for k in SUMMARY_KEYS} | {"metrics": {k: v for k, v in r["result"]["metrics"].items() if not isinstance(v, (list, dict))}}
        out.append(item)
    return out


@router.get("/{backtest_id}")
def get_backtest(backtest_id: str, include_trades: bool = Query(True), space: UserSpace = Depends(get_space)):
    record = space.collection("backtests").get(backtest_id)
    if not record:
        raise not_found("Backtest")
    if not include_trades and record.get("result"):
        record = {**record, "result": {**record["result"], "trades": []}}
    return record


@router.delete("/{backtest_id}", status_code=204)
def delete_backtest(backtest_id: str, space: UserSpace = Depends(get_space)):
    if not space.collection("backtests").delete(backtest_id):
        raise not_found("Backtest")
