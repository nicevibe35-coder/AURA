"""The most important strategy test: removing FUTURE candles must never change a PAST decision.

If any rule peeked at a later candle (an unconfirmed swing, an unfinished higher-timeframe candle, a
future close), then cutting the data short would change signals that were already "known". We cut the
data at many points and require identical earlier signals. The data is a SYNTHETIC random walk, not market data.
"""
import numpy as np
import pandas as pd
import pytest

from engine.data.timeframes import CANDLE_COLUMNS
from engine.strategies import StructureConfig, StructureStrategy, prepare_data
from engine.strategies.setups import SetupConfig


def synthetic_candles(seed, periods=6000, timeframe_minutes=15):
    """Random walk with alternating drift regimes so that trends, sweeps and retests all occur."""
    rng = np.random.default_rng(seed)
    drift = np.repeat(rng.choice([-0.06, 0.0, 0.06], size=periods // 400 + 1), 400)[:periods]
    steps = rng.normal(drift, 0.9)
    close = 1000 + np.cumsum(steps)
    open_ = np.concatenate([[1000.0], close[:-1]])
    wiggle = np.abs(rng.normal(0, 0.5, periods))
    high = np.maximum(open_, close) + wiggle
    low = np.minimum(open_, close) - np.abs(rng.normal(0, 0.5, periods))
    ts = pd.date_range("2026-01-05", periods=periods, freq=f"{timeframe_minutes}min", tz="UTC")
    return pd.DataFrame({"timestamp": ts, "open": open_, "high": high, "low": low, "close": close, "volume": 1.0})[CANDLE_COLUMNS]


def permissive_strategy():
    cfg = StructureConfig(exec_timeframe="15M", require_secondary_agreement=False,
                          setup=SetupConfig(swing_length=2, min_wick_ratio=0.2, rejection_window=3, max_stop_atr=8.0, min_stop_atr=0.2))
    return StructureStrategy(cfg)


def signals_for(candles, strategy):
    data = prepare_data(candles, "15M", strategy.required_higher_timeframes())
    return strategy.generate_signals(data)


def keyset(result, up_to_index):
    return [(s.index, s.direction, round(s.stop, 8), round(s.zone_low, 8), round(s.zone_high, 8), s.signal_time) for s in result.signals if s.index < up_to_index]


@pytest.mark.parametrize("seed", [1, 2, 3])
def test_cutting_off_future_candles_never_changes_earlier_signals(seed):
    candles = synthetic_candles(seed)
    strategy = permissive_strategy()
    full = signals_for(candles, strategy)
    assert len(full.signals) >= 3, "the synthetic data must produce signals, otherwise this test proves nothing"
    for cut in (900, 1777, 2500, 3333, 4800, 5999):
        partial = signals_for(candles.iloc[: cut + 1].reset_index(drop=True), strategy)
        assert keyset(partial, cut) == keyset(full, cut), f"seed {seed}: signals before candle {cut} changed when later candles were removed"


def test_changing_only_the_future_does_not_change_the_past():
    candles = synthetic_candles(11)
    altered = candles.copy()
    cut = 3000
    altered.loc[cut + 1 :, ["open", "high", "low", "close"]] = altered.loc[cut + 1 :, ["open", "high", "low", "close"]] + 50.0   # a different future
    strategy = permissive_strategy()
    a, b = signals_for(candles, strategy), signals_for(altered, strategy)
    assert len(a.signals) > 0
    assert keyset(a, cut) == keyset(b, cut)


def test_signal_time_is_the_close_of_the_confirming_candle_and_entry_candle_exists():
    candles = synthetic_candles(2)
    result = signals_for(candles, permissive_strategy())
    for s in result.signals:
        assert s.signal_time == candles["timestamp"].iloc[s.index] + pd.Timedelta(minutes=15)
        assert s.index + 1 < len(candles)


def test_no_duplicate_signals_for_the_same_setup():
    result = signals_for(synthetic_candles(3), permissive_strategy())
    keys = [(s.direction, s.swept_level, s.zone_low, s.zone_high) for s in result.signals]
    assert len(keys) == len(set(keys))
    assert len({(s.index, s.direction) for s in result.signals}) == len(result.signals)


def test_every_decision_has_a_reason_and_accepted_ones_match_signals():
    result = signals_for(synthetic_candles(1), permissive_strategy())
    assert all(d.reason for d in result.decisions)
    accepted = {(d.index, d.direction) for d in result.decisions if d.outcome == "accepted"}
    assert accepted == {(s.index, s.direction) for s in result.signals}


def test_signals_respect_the_bias_direction_and_risk_rules():
    result = signals_for(synthetic_candles(2), permissive_strategy())
    for s in result.signals:
        assert (s.direction == "long") == (s.htf_bias == 1)
        assert s.rr >= 2.0
        if s.direction == "long":
            assert s.stop < s.zone_low and s.stop < s.reference_close
        else:
            assert s.stop > s.zone_high and s.stop > s.reference_close


def test_wrong_timeframe_data_is_refused():
    from engine.errors import ConfigError
    strategy = permissive_strategy()
    data = prepare_data(synthetic_candles(1, periods=2000, timeframe_minutes=5), "5M", strategy.required_higher_timeframes())
    with pytest.raises(ConfigError):
        strategy.generate_signals(data)
