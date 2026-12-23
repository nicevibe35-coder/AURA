"""The XAUUSD structure strategy: higher-timeframe bias + liquidity sweep / CHoCH / order block retest on the execution timeframe.

Despite the name it is not tied to gold: the markets it runs on are chosen in the backtest configuration.
"""
from dataclasses import dataclass, field, fields

import numpy as np
import pandas as pd

from engine.data.timeframes import timeframe_delta
from engine.errors import ConfigError
from engine.strategies.base import Decision, MultiTimeframeData, Signal, SignalResult, Strategy
from engine.strategies.setups import SetupConfig, detect_setups
from engine.strategies.structure import average_true_range, structure_bias


@dataclass
class StructureConfig:
    primary_htf: str = "4H"
    secondary_htf: str = "1H"
    exec_timeframe: str = "15M"
    htf_swing_length: int = 2
    require_secondary_agreement: bool = True   # the 1H structure must be the same direction or neutral
    atr_period: int = 14
    setup: SetupConfig = field(default_factory=SetupConfig)

    def validate(self) -> None:
        if self.exec_timeframe not in ("5M", "15M"):
            raise ConfigError("exec_timeframe must be 5M or 15M")
        if self.primary_htf not in ("4H", "1H") or self.secondary_htf not in ("4H", "1H"):
            raise ConfigError("higher timeframes must be 1H or 4H")
        if timeframe_delta(self.primary_htf) < timeframe_delta(self.secondary_htf):
            raise ConfigError("primary_htf must be at least as long as secondary_htf")
        if self.htf_swing_length < 1 or self.atr_period < 2:
            raise ConfigError("htf_swing_length must be >= 1 and atr_period >= 2")
        self.setup.validate()

    @classmethod
    def from_dict(cls, data: dict) -> "StructureConfig":
        """Build and validate a config from plain JSON. Unknown keys are rejected so typos are never silently ignored."""
        data = dict(data or {})
        setup_data = data.pop("setup", {}) or {}
        own = {f.name for f in fields(cls)} - {"setup"}
        setup_names = {f.name for f in fields(SetupConfig)}
        unknown = [k for k in data if k not in own] + [f"setup.{k}" for k in setup_data if k not in setup_names]
        if unknown:
            raise ConfigError("Unknown strategy setting(s): " + ", ".join(unknown))
        try:
            cfg = cls(**data, setup=SetupConfig(**setup_data))
        except TypeError as exc:
            raise ConfigError(f"Invalid strategy settings: {exc}") from None
        cfg.validate()
        return cfg

    def to_dict(self) -> dict:
        d = {k: v for k, v in self.__dict__.items() if k != "setup"}
        d["setup"] = self.setup.to_dict()
        return d


def _bias_for_exec(frame: pd.DataFrame, k: int, decision_times: pd.Series) -> np.ndarray:
    """Higher-timeframe bias that was KNOWN at each execution decision time (candles whose close_time <= decision time)."""
    if frame.empty:
        return np.zeros(len(decision_times), dtype=np.int8)
    bias = structure_bias(frame["high"].to_numpy(), frame["low"].to_numpy(), k)
    closes = frame["close_time"].to_numpy(dtype="datetime64[ns]")
    pos = np.searchsorted(closes, decision_times.to_numpy(dtype="datetime64[ns]"), side="right") - 1
    return np.where(pos >= 0, bias[np.clip(pos, 0, None)], 0).astype(np.int8)


class StructureStrategy(Strategy):
    name = "structure_sweep"

    def __init__(self, config: StructureConfig | None = None):
        self.config = config or StructureConfig()
        self.config.validate()

    def required_higher_timeframes(self) -> list[str]:
        return sorted({self.config.primary_htf, self.config.secondary_htf}, key=timeframe_delta)

    def generate_signals(self, data: MultiTimeframeData) -> SignalResult:
        cfg = self.config
        ex = data.exec
        if data.exec_timeframe != cfg.exec_timeframe:
            raise ConfigError(f"Data is {data.exec_timeframe} but the strategy expects {cfg.exec_timeframe}")
        if len(ex) < 50:
            return SignalResult([], [], {}, cfg.to_dict())

        delta = timeframe_delta(cfg.exec_timeframe)
        decision_times = ex["timestamp"] + delta                          # a candle's data is known at its close
        primary = _bias_for_exec(data.higher[cfg.primary_htf], cfg.htf_swing_length, decision_times)
        secondary = _bias_for_exec(data.higher[cfg.secondary_htf], cfg.htf_swing_length, decision_times)
        bias = primary.copy()
        if cfg.require_secondary_agreement:
            bias = np.where((secondary == 0) | (secondary == primary), primary, 0).astype(np.int8)

        o, h, l, c = (ex[k].to_numpy(dtype=float) for k in ("open", "high", "low", "close"))
        atr = average_true_range(h, l, c, cfg.atr_period)
        longs, shorts, raw_decisions, stats = detect_setups(o, h, l, c, atr, bias, cfg.setup)

        last = len(ex) - 1
        signals: list[Signal] = []
        for direction, raws, sign in (("long", longs, 1), ("short", shorts, -1)):
            for r in raws:
                if r.index >= last:
                    continue                                                # no following candle to enter on
                signals.append(Signal(
                    index=r.index, signal_time=decision_times.iloc[r.index], direction=direction, stop=r.stop, rr=cfg.setup.rr,
                    reference_close=r.reference_close, zone_low=r.zone_low, zone_high=r.zone_high, swept_level=r.swept_level,
                    choch_level=r.choch_level, htf_bias=sign, atr=r.atr,
                    reason=f"{direction.capitalize()}: {cfg.primary_htf} bias {'bullish' if sign == 1 else 'bearish'}"
                           f"{' (' + cfg.secondary_htf + ' agrees or neutral)' if cfg.require_secondary_agreement else ''}; {r.explanation}"))
        signals.sort(key=lambda s: (s.index, s.direction))
        decisions = [Decision(d.index, decision_times.iloc[d.index], direction, d.outcome, d.reason) for direction, d in raw_decisions]
        decisions.sort(key=lambda d: (d.index, d.direction))
        return SignalResult(signals, decisions, stats, cfg.to_dict())
