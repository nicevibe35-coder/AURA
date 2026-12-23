"""Timeframes and resampling.

Conventions (used everywhere in AURA):
  * A candle's `timestamp` is its OPEN time, in UTC.
  * A candle is only knowable at its CLOSE time = open time + timeframe length.
  * Higher-timeframe bars are anchored to 00:00 UTC (so 4H bars open at 00, 04, 08, 12, 16, 20 UTC).
    Some brokers anchor to a different hour (e.g. New York close). Their 4H candles would differ.
"""
import pandas as pd

from engine.errors import DataValidationError

TIMEFRAME_MINUTES: dict[str, int] = {"1M": 1, "5M": 5, "15M": 15, "30M": 30, "1H": 60, "4H": 240, "1D": 1440}

OHLCV = ["open", "high", "low", "close", "volume"]
CANDLE_COLUMNS = ["timestamp", *OHLCV]


def timeframe_delta(timeframe: str) -> pd.Timedelta:
    try:
        return pd.Timedelta(minutes=TIMEFRAME_MINUTES[timeframe])
    except KeyError:
        raise DataValidationError(f"Unsupported timeframe '{timeframe}'. Supported: {', '.join(TIMEFRAME_MINUTES)}") from None


def resample_candles(candles: pd.DataFrame, base_timeframe: str, target_timeframe: str) -> pd.DataFrame:
    """Combine small candles into larger ones, keeping only COMPLETE target candles.

    A target candle is complete when the data has moved past its end, meaning the last base candle
    in the dataset opens at or after (target end - base length). The final, still-forming candle is dropped,
    so it can never leak unfinished information into a decision.
    """
    base = timeframe_delta(base_timeframe)
    target = timeframe_delta(target_timeframe)
    if target < base or target % base != pd.Timedelta(0):
        raise DataValidationError(f"Cannot build {target_timeframe} candles from {base_timeframe} candles.")
    if candles.empty:
        return candles.copy()
    if target == base:
        return candles.reset_index(drop=True).copy()

    frame = candles.set_index("timestamp")
    grouped = frame.resample(target, origin="epoch", label="left", closed="left")
    out = grouped.agg({"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"})
    out = out.dropna(subset=["open"])  # periods with no data at all (weekends) produce no candle

    last_base_open = frame.index.max()
    complete = (out.index + target) <= (last_base_open + base)
    return out[complete].reset_index()
