"""Setup detection: liquidity sweep -> change of character -> order block -> retest -> rejection.

Every rule is a mechanical test on candle numbers. See docs/STRATEGY_RULES.md for the full definitions
and the places where an interpretation had to be chosen.

The detector is written ONCE for long setups. Short setups run the same code on a mirrored price series
(open, high, low, close -> -open, -low, -high, -close), so both directions are guaranteed to follow identical rules.
"""
from dataclasses import asdict, dataclass

import numpy as np

from engine.errors import ConfigError
from engine.strategies.structure import find_swings


@dataclass
class SetupConfig:
    swing_length: int = 2             # candles on each side that define an execution-timeframe swing point
    max_swing_age: int = 300          # a swing older than this many candles is no longer treated as live liquidity
    max_bars_sweep_to_choch: int = 24
    max_bars_choch_to_retest: int = 48
    rejection_window: int = 2         # candles AFTER the first zone touch that may still produce a rejection
    min_wick_ratio: float = 0.35      # rejection candle: lower wick must be at least this share of its range
    max_ob_atr: float = 3.0           # order block taller than this many ATRs is rejected as too large
    stop_buffer_atr: float = 0.1      # stop is placed this many ATRs beyond the setup extreme
    min_stop_atr: float = 0.3         # stop distance below this many ATRs is rejected as too tight
    max_stop_atr: float = 4.0         # stop distance above this many ATRs is rejected as too wide
    rr: float = 2.0                   # reward-to-risk target
    min_rr: float = 2.0               # minimum allowed reward-to-risk

    def validate(self) -> None:
        problems = []
        if self.swing_length < 1: problems.append("swing_length must be at least 1")
        if self.max_bars_sweep_to_choch < 1 or self.max_bars_choch_to_retest < 1: problems.append("bar limits must be at least 1")
        if self.rejection_window < 0: problems.append("rejection_window cannot be negative")
        if not 0 <= self.min_wick_ratio <= 1: problems.append("min_wick_ratio must be between 0 and 1")
        if self.min_rr < 1: problems.append("min_rr must be at least 1")
        if self.rr < self.min_rr: problems.append(f"rr ({self.rr}) cannot be below min_rr ({self.min_rr})")
        if self.min_stop_atr <= 0 or self.max_stop_atr <= self.min_stop_atr: problems.append("stop ATR limits must satisfy 0 < min < max")
        if self.stop_buffer_atr < 0: problems.append("stop_buffer_atr cannot be negative")
        if problems:
            raise ConfigError("; ".join(problems))

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class RawSignal:
    index: int
    stop: float
    zone_low: float
    zone_high: float
    swept_level: float
    choch_level: float
    atr: float
    reference_close: float
    explanation: str


@dataclass
class RawDecision:
    index: int
    outcome: str
    reason: str


def _detect_long(o, h, l, c, atr, allowed, cfg: SetupConfig):
    n = len(c)
    k = cfg.swing_length
    is_high, is_low = find_swings(h, l, k)
    highs: list[tuple[int, float]] = []     # confirmed swing highs (index, price)
    lows: list[list] = []                   # live swing lows [index, price, consumed]
    signals: list[RawSignal] = []
    decisions: list[RawDecision] = []
    stats = {"sweeps_against_htf_bias": 0, "sweeps_ignored_setup_active": 0}
    setup: dict | None = None

    def cancel(t: int, reason: str):
        nonlocal setup
        decisions.append(RawDecision(t, "rejected", reason))
        setup = None

    for t in range(n):
        i = t - k                            # a swing at candle i is only known once candle i+k has closed
        if i >= 0:
            if is_high[i]:
                highs.append((i, float(h[i])))
            if is_low[i]:
                lows.append([i, float(l[i]), False])
        if np.isnan(atr[t]):
            continue

        # ---- advance an existing setup (uses candle t, which is closed) ----
        if setup is not None and t > setup["sweep_idx"]:
            setup["extreme"] = min(setup["extreme"], float(l[t]))
            if not allowed[t]:
                cancel(t, "htf_bias_changed")
            elif setup["stage"] == "choch":
                if c[t] < setup["sweep_low"]:
                    cancel(t, "sweep_failed: price closed below the sweep low")
                elif t - setup["sweep_idx"] > cfg.max_bars_sweep_to_choch:
                    cancel(t, "choch_timeout")
                elif c[t] > setup["choch_level"]:
                    # Order block = the LAST bearish candle from the sweep candle up to this CHoCH candle.
                    candidates = [j for j in range(setup["sweep_idx"], t + 1) if c[j] < o[j]]
                    if not candidates:
                        cancel(t, "no_order_block: no bearish candle between sweep and CHoCH")
                    else:
                        j = candidates[-1]
                        if (h[j] - l[j]) > cfg.max_ob_atr * atr[t]:
                            cancel(t, "order_block_too_large")
                        else:
                            setup.update(stage="retest", choch_idx=t, ob_idx=j, ob_low=float(l[j]), ob_high=float(h[j]), first_touch=None)
            else:  # stage == "retest"
                if c[t] < setup["ob_low"]:
                    cancel(t, "ob_invalidated: price closed below the order block")
                else:
                    if setup["first_touch"] is None and l[t] <= setup["ob_high"]:
                        setup["first_touch"] = t
                    if setup["first_touch"] is None:
                        if t - setup["choch_idx"] > cfg.max_bars_choch_to_retest:
                            cancel(t, "retest_timeout")
                    else:
                        rng = h[t] - l[t]
                        wick = (min(o[t], c[t]) - l[t]) / rng if rng > 0 else 0.0
                        if c[t] > setup["ob_high"] and c[t] > o[t] and wick >= cfg.min_wick_ratio:
                            stop = setup["extreme"] - cfg.stop_buffer_atr * atr[t]
                            risk = c[t] - stop
                            if risk < cfg.min_stop_atr * atr[t]:
                                cancel(t, "stop_too_tight: stop distance below minimum ATR multiple")
                            elif risk > cfg.max_stop_atr * atr[t]:
                                cancel(t, "stop_too_wide: stop distance above maximum ATR multiple")
                            else:
                                text = (f"swept swing low {setup['swept_level']:.5g} (candle {setup['sweep_idx']}); CHoCH close above {setup['choch_level']:.5g} (candle {setup['choch_idx']}); "
                                        f"order block {setup['ob_low']:.5g}-{setup['ob_high']:.5g} retested and rejected at candle {t} (lower wick {wick:.0%} of range)")
                                signals.append(RawSignal(t, float(stop), setup["ob_low"], setup["ob_high"], setup["swept_level"], setup["choch_level"], float(atr[t]), float(c[t]), text))
                                decisions.append(RawDecision(t, "accepted", text))
                                setup = None
                        elif t - setup["first_touch"] >= cfg.rejection_window:
                            cancel(t, "no_rejection: zone touched but no rejecting candle in the window")

        # ---- liquidity: consume swing lows that candle t traded below; detect a sweep ----
        swept = None
        for sw in lows:
            if not sw[2] and l[t] < sw[1]:
                sw[2] = True                                   # traded through: this liquidity is used up either way
                if c[t] > sw[1] and t - sw[0] <= cfg.max_swing_age and (swept is None or sw[0] > swept[0]):
                    swept = sw                                 # wicked below and closed back above: a sweep
        lows = [s for s in lows if not s[2] and t - s[0] <= cfg.max_swing_age]

        if swept is not None:
            if not allowed[t]:
                stats["sweeps_against_htf_bias"] += 1
            elif setup is not None and setup["stage"] == "retest":
                stats["sweeps_ignored_setup_active"] += 1
            else:
                reference = next((price for (_, price) in reversed(highs) if price > c[t]), None)   # most recent swing high above the close
                if reference is None:
                    decisions.append(RawDecision(t, "rejected", "no_structure_reference: no confirmed swing high above price"))
                else:
                    if setup is not None:
                        decisions.append(RawDecision(t, "rejected", "replaced_by_newer_sweep"))
                    setup = {"stage": "choch", "sweep_idx": t, "swept_level": swept[1], "sweep_low": float(l[t]), "extreme": float(l[t]), "choch_level": reference}
    return signals, decisions, stats


_MIRROR_WORDS = [("swept swing low", "swept swing high"), ("CHoCH close above", "CHoCH close below"), ("closed below", "closed above"),
                 ("lower wick", "upper wick"), ("sweep low", "sweep high"), ("bearish candle", "bullish candle"), ("below the order block", "above the order block")]


def _mirror_text(text: str) -> str:
    for a, b in _MIRROR_WORDS:
        text = text.replace(a, b)
    return text


def detect_setups(o, h, l, c, atr, bias, cfg: SetupConfig):
    """Return (long_signals, short_signals, decisions_with_direction, stats). `bias` is +1/-1/0 per candle."""
    cfg.validate()
    o, h, l, c, atr, bias = (np.asarray(x) for x in (o, h, l, c, atr, bias))
    long_sig, long_dec, long_stats = _detect_long(o, h, l, c, atr, bias == 1, cfg)
    s_sig, s_dec, s_stats = _detect_long(-o, -l, -h, -c, atr, bias == -1, cfg)      # mirrored series = short setups
    shorts = [RawSignal(s.index, -s.stop, -s.zone_high, -s.zone_low, -s.swept_level, -s.choch_level, s.atr, -s.reference_close,
                        _mirror_text(s.explanation))
              for s in s_sig]
    for d in s_dec:
        d.reason = _mirror_text(d.reason)
    decisions = [("long", d) for d in long_dec] + [("short", d) for d in s_dec]
    stats = {k: long_stats[k] + s_stats[k] for k in long_stats}
    return long_sig, shorts, decisions, stats
