"""Test helpers. All prices here are SYNTHETIC numbers invented for tests. They are not market data."""
import numpy as np
import pandas as pd

from engine.data.timeframes import CANDLE_COLUMNS, timeframe_delta


def make_candles(start="2026-01-05 00:00", periods=100, timeframe="5M", base=100.0, step=0.0):
    """Flat or linearly drifting synthetic candles: open=base+i*step, high=open+1, low=open-1, close=open+0.5."""
    ts = pd.date_range(start, periods=periods, freq=timeframe_delta(timeframe), tz="UTC")
    opens = base + np.arange(periods) * step
    return pd.DataFrame({"timestamp": ts, "open": opens, "high": opens + 1, "low": opens - 1, "close": opens + 0.5, "volume": 10.0})[CANDLE_COLUMNS]


def to_csv(df, time_col="time"):
    out = df.copy()
    out["timestamp"] = out["timestamp"].dt.strftime("%Y-%m-%d %H:%M:%S")
    return out.rename(columns={"timestamp": time_col}).to_csv(index=False)
