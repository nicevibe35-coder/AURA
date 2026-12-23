import pytest

from engine.backtest import BacktestConfig
from engine.errors import ConfigError
from engine.optimise import grid_search
from engine.optimise.grid import _apply
from engine.tests.test_strategy_lookahead import synthetic_candles

BASE = {"require_secondary_agreement": False, "setup": {"min_wick_ratio": 0.2, "rejection_window": 3, "max_stop_atr": 8.0, "min_stop_atr": 0.2}}
GRID = {"setup.rr": [2.0, 3.0], "setup.stop_buffer_atr": [0.05, 0.2]}


def go(candles=None, **kw):
    kw.setdefault("grid", GRID)
    return grid_search(candles if candles is not None else synthetic_candles(1), "15M", "XAUUSD", BASE, backtest_config=BacktestConfig(), min_trades=3, **kw)


def test_split_is_chronological_and_non_overlapping():
    r = go()
    assert r["train_period"][1] < r["test_period"][0]
    assert r["combinations_tried"] == 4


def test_ranking_uses_training_only():
    r = go()
    scores = [x["score"] for x in r["top"]]
    assert scores == sorted(scores, reverse=True)
    assert all(x["score"] == x["train"]["profit_factor"] for x in r["top"])
    assert r["best"]["test"] is not None


def test_changing_only_the_test_period_never_changes_the_ranking():
    c = synthetic_candles(1)
    altered = c.copy()
    cut = int(len(c) * 0.7)
    altered.loc[cut:, ["open", "high", "low", "close"]] += 40.0
    a, b = go(c), go(altered)
    assert [x["params"] for x in a["top"]] == [x["params"] for x in b["top"]]
    assert [x["train"] for x in a["top"]] == [x["train"] for x in b["top"]]


def test_reproducible():
    assert go() == go()


def test_grid_limits_and_unknown_parameters():
    with pytest.raises(ConfigError):
        go(grid={"setup.rr": [2.0 + i / 10 for i in range(10)], "setup.stop_buffer_atr": [0.01 * i for i in range(1, 10)], "setup.min_wick_ratio": [0.1 * i for i in range(1, 4)]})
    with pytest.raises(ConfigError):
        go(grid={"live_trading_enabled": [True]})
    with pytest.raises(ConfigError):
        go(grid={})
    with pytest.raises(ConfigError):
        go(objective="made_up")
    with pytest.raises(ConfigError):
        go(train_fraction=0.99)


def test_disallowed_combinations_are_skipped_and_counted():
    r = go(grid={"setup.rr": [1.0, 2.0]})       # rr below min_rr is not allowed
    assert r["combinations_skipped"] == 1 and r["combinations_tried"] == 1


def test_overfitting_and_multiple_testing_warnings_present():
    r = go()
    assert any("parameter sets were tried" in w for w in r["warnings"])


def test_apply_does_not_mutate_base():
    base = {"setup": {"rr": 2.0}}
    _apply(base, {"setup.rr": 3.0})
    assert base == {"setup": {"rr": 2.0}}
