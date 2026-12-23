"""Performance statistics computed from closed trades only. Drawdown uses closed-trade balance (not intratrade swings)."""
from collections import Counter

import pandas as pd


def _streak(flags: list[bool]) -> int:
    best = run = 0
    for f in flags:
        run = run + 1 if f else 0
        best = max(best, run)
    return best


def calculate_metrics(trades, skipped, curve, initial_balance: float) -> dict:
    n = len(trades)
    pnls = [t.pnl for t in trades]
    wins = [p for p in pnls if p > 0]
    losses = [p for p in pnls if p < 0]
    gross_profit, gross_loss = sum(wins), -sum(losses)

    peak, max_dd, max_dd_pct = initial_balance, 0.0, 0.0
    for point in curve:
        b = point["balance"]
        peak = max(peak, b)
        dd = peak - b
        if dd > max_dd:
            max_dd, max_dd_pct = dd, (dd / peak * 100 if peak > 0 else 0.0)

    monthly: dict[str, dict] = {}
    for t in trades:
        key = pd.Timestamp(t.exit_time).strftime("%Y-%m")
        m = monthly.setdefault(key, {"month": key, "trades": 0, "wins": 0, "pnl": 0.0})
        m["trades"] += 1
        m["wins"] += t.pnl > 0
        m["pnl"] += t.pnl

    def side(direction: str) -> dict:
        ts = [t for t in trades if t.direction == direction]
        return {"trades": len(ts), "net_pnl": sum(t.pnl for t in ts), "win_rate_pct": (sum(t.pnl > 0 for t in ts) / len(ts) * 100) if ts else 0.0}

    end_balance = curve[-1]["balance"] if curve else initial_balance
    return {
        "total_trades": n,
        "wins": len(wins),
        "losses": len(losses),
        "breakeven": n - len(wins) - len(losses),
        "win_rate_pct": (len(wins) / n * 100) if n else 0.0,
        "net_pnl": sum(pnls),
        "gross_profit": gross_profit,
        "gross_loss": gross_loss,
        "profit_factor": (gross_profit / gross_loss) if gross_loss > 0 else None,   # None = undefined (no losing trades)
        "avg_win": (gross_profit / len(wins)) if wins else 0.0,
        "avg_loss": (-gross_loss / len(losses)) if losses else 0.0,
        "expectancy": (sum(pnls) / n) if n else 0.0,
        "expectancy_r": (sum(t.r_multiple for t in trades) / n) if n else 0.0,
        "avg_r_multiple": (sum(t.r_multiple for t in trades) / n) if n else 0.0,
        "max_drawdown": max_dd,
        "max_drawdown_pct": max_dd_pct,
        "max_consecutive_wins": _streak([p > 0 for p in pnls]),
        "max_consecutive_losses": _streak([p < 0 for p in pnls]),
        "total_commission": sum(t.commission for t in trades),
        "initial_balance": initial_balance,
        "final_balance": end_balance,
        "return_pct": (end_balance / initial_balance - 1) * 100,
        "exit_reasons": dict(Counter(t.exit_reason for t in trades)),
        "skipped_reasons": dict(Counter(s.reason for s in skipped)),
        "long": side("long"),
        "short": side("short"),
        "monthly": sorted(monthly.values(), key=lambda m: m["month"]),
    }
