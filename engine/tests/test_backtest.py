"""Backtester tests. Every expected number below was worked out by hand (shown in comments), not copied from output."""
import pandas as pd
import pytest

from engine.backtest import BacktestConfig, calculate_metrics, run_backtest, simulate
from engine.backtest.simulator import Trade
from engine.data.timeframes import CANDLE_COLUMNS
from engine.errors import ConfigError
from engine.markets import get_market
from engine.strategies.base import Signal

XAU = get_market("XAUUSD")
ZERO = dict(spread=0.0, slippage=0.0, commission_per_lot=0.0)


def candles(rows, start="2026-03-02 00:00", freq="15min"):
    """rows = (open, high, low, close). Flat 'filler' candles are easy to add."""
    ts = pd.date_range(start, periods=len(rows), freq=freq, tz="UTC")
    df = pd.DataFrame(rows, columns=["open", "high", "low", "close"])
    df.insert(0, "timestamp", ts)
    df["volume"] = 1.0
    return df[CANDLE_COLUMNS]


def flat(price=2000.0):
    return (price, price + 1, price - 1, price)


def sig(candle_df, index, stop, direction="long", rr=2.0):
    return Signal(index=index, signal_time=candle_df["timestamp"].iloc[index] + pd.Timedelta(minutes=15), direction=direction, stop=stop, rr=rr,
                  reference_close=float(candle_df["close"].iloc[index]), zone_low=0, zone_high=0, swept_level=0, choch_level=0,
                  htf_bias=1 if direction == "long" else -1, atr=1.0, reason="test")


def run(rows, signals_spec, **cfg):
    df = candles(rows)
    signals = [sig(df, *s[:2], **(s[2] if len(s) > 2 else {})) for s in signals_spec]
    config = BacktestConfig(**{**ZERO, **cfg})
    return simulate(df, "15M", signals, XAU, config)


def test_sizing_and_target_hit_exact():
    # balance 10000, risk 1% = 100. entry 2000 (next open), stop 1990 -> dist 10, 100 USD/lot per $1 -> 1000 per lot -> 0.10 lots.
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2021, 1995, 2010)] + [flat(2010)] * 3
    trades, skipped, curve = run(rows, [(0, 1990.0)])
    assert skipped == [] and len(trades) == 1
    t = trades[0]
    assert t.lots == pytest.approx(0.10) and t.risk_amount == pytest.approx(100)
    assert t.entry_price == 2000 and t.entry_index == 1       # signal candle 0 -> enters at the open of candle 1
    assert t.take_profit == pytest.approx(2020)               # 2000 + 2 x 10
    assert t.exit_reason == "target" and t.exit_price == pytest.approx(2020)
    assert t.pnl == pytest.approx(200)                        # 20 x 100 x 0.10
    assert t.r_multiple == pytest.approx(2.0) and t.balance_after == pytest.approx(10200)


def test_entry_uses_next_open_not_signal_close():
    rows = [(2000, 2002, 1999, 2001), (2005, 2006, 2004, 2005), (2005, 2006, 2004, 2005)] + [flat(2005)] * 3
    trades, *_ = run(rows, [(0, 1990.0)])
    assert trades[0].entry_price == 2005


def test_stop_hit_loses_exactly_the_risk():
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2005, 1989, 1995)] + [flat()] * 3
    t = run(rows, [(0, 1990.0)])[0][0]
    assert t.exit_reason == "stop" and t.exit_price == pytest.approx(1990)
    assert t.pnl == pytest.approx(-100) and t.r_multiple == pytest.approx(-1.0)


def test_lots_are_rounded_down_so_risk_is_never_exceeded():
    # stop dist 7 -> 100 / 700 = 0.1428 -> 0.14 lots -> loss at stop = 7 x 100 x 0.14 = 98 (not 100.0+)
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2000, 1990, 1995)] + [flat()] * 3
    t = run(rows, [(0, 1993.0)])[0][0]
    assert t.lots == pytest.approx(0.14) and t.pnl == pytest.approx(-98)


def test_stop_and_target_in_same_candle_assumes_stop_first():
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2030, 1985, 2000)] + [flat()] * 3
    t = run(rows, [(0, 1990.0)])[0][0]
    assert t.exit_reason == "stop"


def test_gap_through_stop_fills_at_the_gap_open():
    rows = [flat(), (2000, 2000, 2000, 2000), (1980, 1982, 1975, 1978)] + [flat(1978)] * 3
    t = run(rows, [(0, 1990.0)])[0][0]
    assert t.gap_exit and t.exit_price == pytest.approx(1980)
    assert t.pnl == pytest.approx(-200)                       # 20 x 100 x 0.10, double the planned risk: gaps are real


def test_costs_long_hand_calculated():
    # spread 0.30 (half 0.15), slippage 0.05, commission 7/lot.
    # entry = 2000 + 0.15 + 0.05 = 2000.20 ; stop 1990 -> dist 10.20 ; per-lot loss = (10.20 + 0.05) x 100 + 7 = 1032 -> 100/1032 = 0.0969 -> 0.09 lots
    # stop fill = 1990 - 0.05 = 1989.95 ; pnl = (1989.95 - 2000.20) x 100 x 0.09 - 7 x 0.09 = -92.25 - 0.63 = -92.88
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2000, 1980, 1985)] + [flat(1985)] * 3
    t = run(rows, [(0, 1990.0)], spread=0.30, slippage=0.05, commission_per_lot=7.0)[0][0]
    assert t.entry_price == pytest.approx(2000.20) and t.lots == pytest.approx(0.09)
    assert t.exit_price == pytest.approx(1989.95)
    assert t.commission == pytest.approx(0.63) and t.pnl == pytest.approx(-92.88)


def test_spread_widens_the_trigger_levels():
    # long stop is hit on the BID: low - 0.15 <= 1990 -> low <= 1990.15
    kw = dict(spread=0.30, slippage=0.0, commission_per_lot=0.0)
    base = [flat(), (2000, 2000, 2000, 2000)]
    hit = run(base + [(2000, 2001, 1990.10, 1995)] + [flat()] * 3, [(0, 1990.0)], **kw)[0][0]
    miss = run(base + [(2000, 2001, 1990.20, 1995)] + [flat()] * 3, [(0, 1990.0)], **kw)[0][0]
    assert hit.exit_reason == "stop" and miss.exit_reason != "stop"
    # target = 2000.15 + 2 x 10.15 = 2020.45 ; hit when high - 0.15 >= 2020.45 -> high >= 2020.60 (tested at 2020.65 to stay clear of float rounding)
    assert miss.take_profit == pytest.approx(2020.45)
    tp_miss = run(base + [(2000, 2020.50, 1995, 2010)] + [flat(2010)] * 3, [(0, 1990.0)], **kw)[0][0]
    tp_hit = run(base + [(2000, 2020.65, 1995, 2010)] + [flat(2010)] * 3, [(0, 1990.0)], **kw)[0][0]
    assert tp_miss.exit_reason != "target" and tp_hit.exit_reason == "target"


def test_short_is_the_mirror_of_long():
    # entry = 2000 - 0.15 - 0.05 = 1999.80 ; stop 2010 -> dist 10.20 ; stop fill = 2010 + 0.05 ; same size and loss as the long test
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2020, 2000, 2015)] + [flat(2015)] * 3
    t = run(rows, [(0, 2010.0, {"direction": "short"})], spread=0.30, slippage=0.05, commission_per_lot=7.0)[0][0]
    assert t.entry_price == pytest.approx(1999.80) and t.lots == pytest.approx(0.09)
    assert t.exit_reason == "stop" and t.exit_price == pytest.approx(2010.05) and t.pnl == pytest.approx(-92.88)
    # short target: 1999.80 - 20.40 = 1979.40
    win = run([flat(), (2000, 2000, 2000, 2000), (2000, 2000, 1970, 1975)] + [flat(1975)] * 3, [(0, 2010.0, {"direction": "short"})], spread=0.30, slippage=0.05, commission_per_lot=7.0)[0][0]
    assert win.exit_reason == "target" and win.take_profit == pytest.approx(1979.40)
    assert win.pnl == pytest.approx(20.40 * 100 * 0.09 - 0.63)   # 183.60 - 0.63 = 182.97


def test_max_hold_exits_at_close_of_the_right_candle():
    # entry candle idx1 opens 00:15; hold 1h -> exit when candle close_time >= 01:15 -> candle idx4 (opens 01:00, closes 01:15)
    rows = [flat()] + [(2000, 2003, 1997, 2001)] * 8
    trades, *_ = run(rows, [(0, 1990.0)], max_hold_hours=1.0)
    t = trades[0]
    assert t.exit_reason == "time" and t.exit_index == 4 and t.exit_price == pytest.approx(2001)
    assert t.bars_held == 4


def test_open_position_at_end_of_data_is_closed_and_flagged():
    rows = [flat(), (2000, 2002, 1998, 2001), (2001, 2003, 1999, 2002)]
    t = run(rows, [(0, 1990.0)], max_hold_hours=48)[0][0]
    assert t.exit_reason == "end_of_data" and t.exit_index == 2


def test_signal_on_last_candle_cannot_trade():
    rows = [flat()] * 5
    trades, skipped, _ = run(rows, [(4, 1990.0)])
    assert trades == [] and "no next candle" in skipped[0].reason


def test_only_one_position_at_a_time():
    rows = [flat()] * 12
    trades, skipped, _ = run(rows, [(0, 1990.0), (2, 1990.0), (3, 1990.0)], max_hold_hours=1.0)
    assert len(trades) == 1 or trades[1].entry_index > trades[0].exit_index
    assert any("already open" in s.reason for s in skipped)


def test_max_two_trades_per_day_and_resets_next_day():
    # each trade is a quick stop-out so positions never overlap
    stopper = [(2000, 2000, 2000, 2000), (2000, 2000, 1980, 1985)]
    rows = (stopper * 6) + [flat()] * 2
    sigs = [(0, 1990.0), (4, 1990.0), (8, 1990.0)]
    trades, skipped, _ = run(rows, sigs)
    assert len(trades) == 2 and "daily limit" in skipped[0].reason
    # next calendar day: 192 filler candles (48h) pushes later signals onto a new date
    rows2 = [flat()] * 100 + stopper * 2 + [flat()] * 2
    trades2, *_ = run(rows2, [(100, 1990.0), (102, 1990.0)])
    assert len(trades2) == 2 and trades2[0].entry_time[:10] == trades2[1].entry_time[:10] == "2026-03-03"


def test_trade_is_skipped_when_minimum_lot_would_exceed_risk():
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2000, 1000, 1000)] + [flat()] * 3
    trades, skipped, _ = run(rows, [(0, 100.0)], initial_balance=1000.0)    # dist 1900 x 100 = 190000/lot; risk 10
    assert trades == [] and "minimum lot" in skipped[0].reason


def test_entry_already_beyond_stop_is_skipped():
    rows = [flat(), (1985, 1986, 1984, 1985)] + [flat(1985)] * 3
    trades, skipped, _ = run(rows, [(0, 1990.0)])
    assert trades == [] and "beyond the stop" in skipped[0].reason


def test_accounting_balance_equals_initial_plus_sum_of_pnl():
    rows = ([flat(), (2000, 2000, 2000, 2000), (2000, 2021, 1995, 2010), flat(2010)] * 3)
    trades, _, curve = run(rows, [(0, 1990.0), (4, 1990.0), (8, 1990.0)], spread=0.3, slippage=0.05, commission_per_lot=7)
    assert trades
    assert trades[-1].balance_after == pytest.approx(10000 + sum(t.pnl for t in trades))
    assert curve[-1]["balance"] == pytest.approx(trades[-1].balance_after)
    for t in trades:
        assert t.pnl == pytest.approx(t.gross_pnl - t.commission)


def test_risk_compounds_on_current_balance():
    rows = [flat(), (2000, 2000, 2000, 2000), (2000, 2021, 1995, 2010), flat(2010), (2000, 2000, 2000, 2000), (2000, 2021, 1995, 2010)] + [flat()] * 2
    trades, *_ = run(rows, [(0, 1990.0), (3, 1990.0)])
    assert trades[1].risk_amount == pytest.approx(trades[0].balance_after * 0.01)


# ---- metrics, from a hand-written trade list -------------------------------------------------------
def fake_trade(i, pnl, direction="long", month="2026-03"):
    return Trade(id=i, direction=direction, signal_index=i, signal_time="", entry_index=i, entry_time="", entry_price=0, stop=0, take_profit=0, lots=1,
                 risk_amount=100, exit_index=i, exit_time=f"{month}-10T00:00:00+00:00", exit_price=0, exit_reason="stop", gross_pnl=pnl, commission=0, pnl=pnl,
                 r_multiple=pnl / 100, balance_after=0, bars_held=1)


def test_metrics_hand_calculated():
    pnls = [200, -100, -100, 300, 100]
    trades = [fake_trade(i, p) for i, p in enumerate(pnls)]
    bal, curve = 10000, [{"time": "t0", "balance": 10000}]
    for p in pnls:
        bal += p
        curve.append({"time": "t", "balance": bal})          # 10000, 10200, 10100, 10000, 10300, 10400
    m = calculate_metrics(trades, [], curve, 10000)
    assert m["total_trades"] == 5 and m["wins"] == 3 and m["losses"] == 2
    assert m["win_rate_pct"] == pytest.approx(60)
    assert m["net_pnl"] == 400 and m["gross_profit"] == 600 and m["gross_loss"] == 200
    assert m["profit_factor"] == pytest.approx(3.0)
    assert m["avg_win"] == pytest.approx(200) and m["avg_loss"] == pytest.approx(-100)
    assert m["expectancy"] == pytest.approx(80) and m["expectancy_r"] == pytest.approx(0.8)
    assert m["max_drawdown"] == pytest.approx(200) and m["max_drawdown_pct"] == pytest.approx(200 / 10200 * 100)
    assert m["max_consecutive_wins"] == 2 and m["max_consecutive_losses"] == 2
    assert m["final_balance"] == 10400 and m["return_pct"] == pytest.approx(4.0)
    assert m["monthly"] == [{"month": "2026-03", "trades": 5, "wins": 3, "pnl": 400.0}]


def test_metrics_edge_cases_do_not_crash_or_invent_numbers():
    empty = calculate_metrics([], [], [{"time": None, "balance": 5000}], 5000)
    assert empty["total_trades"] == 0 and empty["profit_factor"] is None and empty["win_rate_pct"] == 0
    only_wins = calculate_metrics([fake_trade(0, 50)], [], [{"time": "a", "balance": 100}, {"time": "b", "balance": 150}], 100)
    assert only_wins["profit_factor"] is None and only_wins["max_drawdown"] == 0


def test_config_validation():
    for bad in (dict(risk_pct=0), dict(risk_pct=11), dict(initial_balance=0), dict(max_trades_per_day=0), dict(max_hold_hours=0), dict(spread=-1), dict(lot_step=0)):
        with pytest.raises(ConfigError):
            BacktestConfig(**bad).validate()


# ---- whole pipeline --------------------------------------------------------------------------------
def test_full_pipeline_has_no_lookahead_and_reconciles():
    from engine.tests.test_strategy_lookahead import permissive_strategy, synthetic_candles
    cs = synthetic_candles(1)
    strat = permissive_strategy()
    full = run_backtest(cs, "15M", strat, "XAUUSD")
    assert full.metrics["total_trades"] >= 3
    assert full.metrics["final_balance"] == pytest.approx(10000 + full.metrics["net_pnl"])
    per_day = {}
    for t in full.trades:
        per_day[t.entry_time[:10]] = per_day.get(t.entry_time[:10], 0) + 1
    assert max(per_day.values()) <= 2
    for a, b in zip(full.trades, full.trades[1:]):
        assert b.entry_index > a.exit_index
    for cut in (1500, 3000, 4500):
        part = run_backtest(cs.iloc[: cut + 1].reset_index(drop=True), "15M", strat, "XAUUSD")
        f = [t.to_dict() for t in full.trades if t.exit_index < cut and t.exit_reason != "end_of_data"]
        p = [t.to_dict() for t in part.trades if t.exit_index < cut and t.exit_reason != "end_of_data"]
        assert f == p, f"trades before candle {cut} changed when future candles were removed"


def test_run_backtest_refuses_tiny_data_and_unknown_market():
    from engine.errors import AuraError
    from engine.tests.test_strategy_lookahead import permissive_strategy, synthetic_candles
    with pytest.raises(AuraError):
        run_backtest(synthetic_candles(1, periods=20), "15M", permissive_strategy(), "XAUUSD")
    with pytest.raises(AuraError):
        run_backtest(synthetic_candles(1), "15M", permissive_strategy(), "NOPE")
