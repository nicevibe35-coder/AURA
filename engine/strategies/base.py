"""Strategy interface and the data containers shared by every strategy.

Signal DETECTION lives in strategies. Trade SIMULATION lives in engine/backtest. They never mix:
a strategy only says "at the close of candle N, a setup was confirmed". It never opens a trade.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field

import pandas as pd

from engine.data.timeframes import resample_candles, timeframe_delta


@dataclass
class MultiTimeframeData:
    """Execution candles plus higher-timeframe candles built from them (complete candles only)."""
    exec_timeframe: str
    exec: pd.DataFrame                          # columns: timestamp (open time), open, high, low, close, volume
    higher: dict[str, pd.DataFrame]             # timeframe -> candles with an extra "close_time" column


def prepare_data(exec_candles: pd.DataFrame, exec_timeframe: str, higher_timeframes: list[str]) -> MultiTimeframeData:
    higher = {}
    for tf in higher_timeframes:
        frame = resample_candles(exec_candles, exec_timeframe, tf)
        frame["close_time"] = frame["timestamp"] + timeframe_delta(tf)
        higher[tf] = frame
    return MultiTimeframeData(exec_timeframe, exec_candles.reset_index(drop=True), higher)


@dataclass
class Signal:
    """A confirmed setup. It is known at the CLOSE of candle `index`; the trade may enter no earlier than the next candle's open."""
    index: int                  # position of the confirming candle in the execution candles
    signal_time: pd.Timestamp   # close time of that candle (the moment the signal becomes known)
    direction: str              # "long" or "short"
    stop: float                 # stop-loss price (beyond the setup extreme plus a buffer)
    rr: float                   # reward-to-risk target; the simulator places the take-profit from the real entry price
    reference_close: float      # close of the confirming candle, used only to estimate stop distance
    zone_low: float
    zone_high: float
    swept_level: float
    choch_level: float
    htf_bias: int               # +1 bullish, -1 bearish
    atr: float
    reason: str                 # plain-language explanation of why the signal was accepted

    def to_dict(self) -> dict:
        data = self.__dict__.copy()
        data["signal_time"] = self.signal_time.isoformat()
        return data


@dataclass
class Decision:
    """One recorded outcome for a setup: accepted, or rejected with the reason."""
    index: int
    time: pd.Timestamp
    direction: str
    outcome: str                # "accepted" or "rejected"
    reason: str

    def to_dict(self) -> dict:
        return {"index": self.index, "time": self.time.isoformat(), "direction": self.direction, "outcome": self.outcome, "reason": self.reason}


@dataclass
class SignalResult:
    signals: list[Signal]
    decisions: list[Decision]
    counts: dict[str, int] = field(default_factory=dict)        # e.g. sweeps ignored because they went against the higher-timeframe bias
    config: dict = field(default_factory=dict)


class Strategy(ABC):
    name: str

    @abstractmethod
    def required_higher_timeframes(self) -> list[str]: ...

    @abstractmethod
    def generate_signals(self, data: MultiTimeframeData) -> SignalResult: ...
