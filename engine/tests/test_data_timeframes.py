import pandas as pd
import pytest

from engine.data.timeframes import resample_candles
from engine.errors import DataValidationError
from engine.tests.helpers import make_candles


def test_resample_aggregates_open_high_low_close_volume():
    base = make_candles("2026-01-05 00:00", periods=6, timeframe="5M", base=100, step=1)    # two 15M candles of 3 bars
    out = resample_candles(base, "5M", "15M")
    assert len(out) == 1 or len(out) == 2
    first = out.iloc[0]
    assert first["timestamp"] == pd.Timestamp("2026-01-05 00:00", tz="UTC")
    assert first["open"] == 100                    # open of first 5M bar
    assert first["high"] == 103                    # highest high: bar 3 open 102 + 1
    assert first["low"] == 99                      # lowest low: bar 1 open 100 - 1
    assert first["close"] == 102.5                 # close of last bar in the window
    assert first["volume"] == 30


def test_final_unfinished_candle_is_dropped():
    base = make_candles("2026-01-05 00:00", periods=5, timeframe="5M")    # 00:00..00:20 -> 15M candle at 00:15 has only 2 of 3 bars
    out = resample_candles(base, "5M", "15M")
    assert list(out["timestamp"]) == [pd.Timestamp("2026-01-05 00:00", tz="UTC")]


def test_last_bar_of_a_period_makes_it_complete():
    base = make_candles("2026-01-05 00:00", periods=6, timeframe="5M")    # 00:00..00:25 -> both 15M candles complete
    assert len(resample_candles(base, "5M", "15M")) == 2


def test_four_hour_candles_anchor_to_utc_midnight():
    base = make_candles("2026-01-05 01:00", periods=12, timeframe="1H")   # starts at 01:00, so first 4H candle (00:00) is partial
    out = resample_candles(base, "1H", "4H")
    assert list(out["timestamp"].dt.hour) == [0, 4, 8]      # the 12:00 candle is still forming, so it is dropped
    assert out.iloc[0]["volume"] == 30           # only 3 hourly bars existed in the 00:00 candle


def test_empty_periods_do_not_create_fake_candles():
    a = make_candles("2026-01-05 00:00", periods=6, timeframe="5M")
    b = make_candles("2026-01-05 06:00", periods=12, timeframe="5M")     # a full hour, so 06:00 is complete
    out = resample_candles(pd.concat([a, b]), "5M", "1H")
    assert list(out["timestamp"].dt.hour) == [0, 6]


def test_invalid_conversions_are_rejected():
    base = make_candles(periods=10, timeframe="15M")
    with pytest.raises(DataValidationError):
        resample_candles(base, "15M", "5M")        # cannot split candles into smaller ones
    with pytest.raises(DataValidationError):
        resample_candles(base, "15M", "7M")        # unsupported timeframe
