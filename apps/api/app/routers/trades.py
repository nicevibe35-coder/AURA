from collections import Counter
from datetime import datetime

from fastapi import APIRouter, Depends, Query

from app.repositories.json_store import UserSpace
from app.services.context import get_space
from app.services.runs import not_found

router = APIRouter(tags=["trades and analytics"])


def _trades(space: UserSpace, backtest_id: str | None) -> list[dict]:
    out = []
    for r in space.collection("backtests").list():
        if backtest_id and r["id"] != backtest_id:
            continue
        for t in (r.get("result") or {}).get("trades", []):
            out.append({**t, "backtest_id": r["id"], "strategy_name": r["strategy_name"], "symbol": r["result"]["symbol"]})
    if backtest_id and not out and not space.collection("backtests").get(backtest_id):
        raise not_found("Backtest")
    return sorted(out, key=lambda t: t["entry_time"], reverse=True)


@router.get("/api/trades")
def list_trades(backtest_id: str | None = None, direction: str | None = Query(None, pattern="^(long|short)$"),
                outcome: str | None = Query(None, pattern="^(win|loss)$"), limit: int = Query(100, ge=1, le=1000), offset: int = Query(0, ge=0),
                space: UserSpace = Depends(get_space)):
    trades = _trades(space, backtest_id)
    if direction:
        trades = [t for t in trades if t["direction"] == direction]
    if outcome:
        trades = [t for t in trades if (t["pnl"] > 0) == (outcome == "win") and t["pnl"] != 0]
    return {"total": len(trades), "limit": limit, "offset": offset, "items": trades[offset: offset + limit]}


@router.get("/api/analytics/trades")
def analytics(backtest_id: str | None = None, space: UserSpace = Depends(get_space)):
    """Breakdowns computed from stored trades. Net P&L only; every number comes from simulated trades, not live trading."""
    trades = _trades(space, backtest_id)

    def bucket(key):
        groups: dict = {}
        for t in trades:
            g = groups.setdefault(key(t), {"trades": 0, "wins": 0, "net_pnl": 0.0})
            g["trades"] += 1
            g["wins"] += t["pnl"] > 0
            g["net_pnl"] += t["pnl"]
        return [{"key": k, **v, "win_rate_pct": v["wins"] / v["trades"] * 100} for k, v in sorted(groups.items())]

    entry = lambda t: datetime.fromisoformat(t["entry_time"])
    r_bins = Counter(max(-5, min(5, int(t["r_multiple"] // 1))) for t in trades)
    return {
        "trade_count": len(trades),
        "by_direction": bucket(lambda t: t["direction"]),
        "by_weekday": bucket(lambda t: entry(t).strftime("%a")),
        "by_hour_utc": bucket(lambda t: entry(t).hour),
        "by_exit_reason": bucket(lambda t: t["exit_reason"]),
        "r_distribution": [{"r_from": k, "count": v} for k, v in sorted(r_bins.items())],
        "note": "R bins are floor(R); values are clamped to [-5, 5].",
    }
