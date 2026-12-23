"""Trade simulation. Independent of any strategy: it only consumes Signal objects and candles.

Price model (all documented limitations, see LIMITATIONS in runner.py):
- Candles are treated as MID prices. A long buys at ask (mid + spread/2 + slippage) and its exits are
  triggered on the bid (mid - spread/2). A short is the mirror image.
- Entry is at the OPEN of the candle after the signal candle. Never earlier.
- Stop and target are checked from the entry candle onward. If both could have been hit inside one
  candle the STOP is assumed to hit first (candles do not say which came first; this is the pessimistic choice).
- A stop that opens beyond its level fills at the open (gap), not at the stop price.
- A target is filled at its price, even if the candle gaps past it (conservative: no price improvement).
- Time exit: at the close of the first candle whose close time is at or after entry + max hold.
- Any position still open on the last candle is closed at that candle's close and flagged "end_of_data".
"""
import math
from dataclasses import asdict, dataclass

import numpy as np
import pandas as pd

from engine.backtest.config import BacktestConfig
from engine.data.timeframes import timeframe_delta
from engine.markets import MarketSpec
from engine.strategies.base import Signal


@dataclass
class Trade:
    id: int
    direction: str
    signal_index: int
    signal_time: str
    entry_index: int
    entry_time: str
    entry_price: float
    stop: float
    take_profit: float
    lots: float
    risk_amount: float
    exit_index: int
    exit_time: str
    exit_price: float
    exit_reason: str            # stop | target | time | end_of_data
    gross_pnl: float
    commission: float
    pnl: float                  # net of commission
    r_multiple: float           # pnl divided by the money risked
    balance_after: float
    bars_held: int
    gap_exit: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class SkippedSignal:
    index: int
    time: str
    direction: str
    reason: str

    def to_dict(self) -> dict:
        return asdict(self)


def _iso(ts) -> str:
    return pd.Timestamp(ts).isoformat()


def simulate(candles: pd.DataFrame, exec_timeframe: str, signals: list[Signal], market: MarketSpec, config: BacktestConfig, *, day_counts: dict[str, int] | None = None) -> tuple[list[Trade], list[SkippedSignal], list[dict]]:
    config.validate()
    costs = config.resolved_costs(market)
    half, slip, commission_per_lot = costs["spread"] / 2, costs["slippage"], costs["commission_per_lot"]
    contract = market.contract_size

    times = candles["timestamp"].reset_index(drop=True)
    o = candles["open"].to_numpy(float)
    h = candles["high"].to_numpy(float)
    l = candles["low"].to_numpy(float)
    c = candles["close"].to_numpy(float)
    n = len(candles)
    step = timeframe_delta(exec_timeframe)
    hold = pd.Timedelta(hours=config.max_hold_hours)

    balance = config.initial_balance
    trades: list[Trade] = []
    skipped: list[SkippedSignal] = []
    curve = [{"time": _iso(times.iloc[0]) if n else None, "balance": balance}]
    last_exit_index = -1
    per_day: dict[str, int] = dict(day_counts or {})      # entries already made on each UTC day (used when continuing paper trading)

    def skip(sig: Signal, reason: str):
        skipped.append(SkippedSignal(sig.index, _iso(sig.signal_time), sig.direction, reason))

    for sig in sorted(signals, key=lambda s: s.index):
        d = 1 if sig.direction == "long" else -1
        e = sig.index + 1
        if e >= n:
            skip(sig, "no next candle to enter on")
            continue
        if e <= last_exit_index:
            skip(sig, "a position was already open")
            continue
        day = times.iloc[e].strftime("%Y-%m-%d")
        if per_day.get(day, 0) >= config.max_trades_per_day:
            skip(sig, f"daily limit of {config.max_trades_per_day} trades reached")
            continue
        if balance <= 0:
            skip(sig, "account balance is zero")
            continue

        entry = o[e] + d * (half + slip)
        stop_dist = d * (entry - sig.stop)
        if stop_dist <= 0:
            skip(sig, "entry price is already beyond the stop")
            continue
        risk_amount = balance * config.risk_pct / 100
        loss_per_lot = (stop_dist + slip) * contract + commission_per_lot      # worst normal stop-out, per lot
        lots = math.floor(risk_amount / loss_per_lot / config.lot_step + 1e-9) * config.lot_step
        lots = round(min(lots, config.max_lots), 8)
        if lots < config.min_lot:
            skip(sig, "stop is too wide for the minimum lot size at this risk")
            continue
        target = entry + d * sig.rr * stop_dist
        adj = -d * half                      # converts a mid price into the price the exit actually trades at

        exit_i = n - 1
        exit_price, reason, gap = c[n - 1] + adj - d * slip, "end_of_data", False
        time_limit = times.iloc[e] + hold
        for j in range(e, n):
            hi, lo, op = h[j] + adj, l[j] + adj, o[j] + adj
            stop_hit = lo <= sig.stop if d == 1 else hi >= sig.stop
            if stop_hit:
                gapped = (op <= sig.stop) if d == 1 else (op >= sig.stop)
                exit_i, reason, gap = j, "stop", bool(gapped)
                exit_price = (op if gapped else sig.stop) - d * slip
                break
            if (hi >= target) if d == 1 else (lo <= target):
                exit_i, reason, exit_price = j, "target", target
                break
            if times.iloc[j] + step >= time_limit:
                exit_i, reason, exit_price = j, "time", c[j] + adj - d * slip
                break

        gross = d * (exit_price - entry) * contract * lots
        commission = commission_per_lot * lots
        pnl = gross - commission
        balance += pnl
        last_exit_index = exit_i
        per_day[day] = per_day.get(day, 0) + 1
        trades.append(Trade(
            id=len(trades) + 1, direction=sig.direction, signal_index=sig.index, signal_time=_iso(sig.signal_time),
            entry_index=e, entry_time=_iso(times.iloc[e]), entry_price=float(entry), stop=float(sig.stop), take_profit=float(target),
            lots=lots, risk_amount=float(risk_amount), exit_index=exit_i, exit_time=_iso(times.iloc[exit_i] + step),
            exit_price=float(exit_price), exit_reason=reason, gross_pnl=float(gross), commission=float(commission), pnl=float(pnl),
            r_multiple=float(pnl / risk_amount), balance_after=float(balance), bars_held=exit_i - e + 1, gap_exit=gap,
        ))
        curve.append({"time": _iso(times.iloc[exit_i] + step), "balance": float(balance)})
    return trades, skipped, curve
