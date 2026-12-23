"""Hand-built charts where the correct answer is known in advance. Prices are SYNTHETIC test numbers."""
import numpy as np

from engine.strategies.setups import SetupConfig, detect_setups
from engine.strategies.structure import average_true_range

# (open, high, low, close). Story for a LONG setup (swing length 2):
#  idx 4  = swing low at 95 (confirmed at idx 6)       idx 8 = swing high at 104 (confirmed at idx 10)
#  idx 13 = sweep: wicks to 94 (below 95) and closes at 95.8 (back above), and is itself bearish -> becomes the order block 94-97
#  idx 16 = CHoCH: closes at 105.5, above the last swing high 104
#  idx 19 = retest of the zone (low 96 <= 97) and rejection (close 98.8 > 97, long lower wick) -> SIGNAL
BASE = [
    (100, 101, 99, 100), (100, 101, 99, 100.5), (100.5, 101, 98, 98.5), (98.5, 99, 96, 96.5), (96.5, 97, 95, 95.5),
    (95.5, 98, 95.5, 97.5), (97.5, 100, 97, 99.5), (99.5, 103, 99, 102.5), (102.5, 104, 101.5, 103), (103, 103.5, 100, 101),
    (101, 102, 99, 99.5), (99.5, 100, 97.5, 98), (98, 98.5, 96, 96.5), (96.5, 97, 94, 95.8), (95.8, 100, 95.6, 99.5),
    (99.5, 103, 99, 102.5), (102.5, 106, 102, 105.5), (105.5, 106, 101, 102), (102, 102.5, 98, 98.5), (98.5, 99, 96, 98.8),
    (98.8, 101, 98.5, 100.5), (100.5, 102, 100, 101.5), (101.5, 103, 101, 102), (102, 104, 101.5, 103),
]


def run(candles, bias_value=1, **overrides):
    arr = np.array(candles, dtype=float)
    o, h, l, c = arr.T
    cfg = SetupConfig(**{"swing_length": 2, **overrides})
    atr = average_true_range(h, l, c, 3)
    bias = np.full(len(c), bias_value)
    return detect_setups(o, h, l, c, atr, bias, cfg)


def test_complete_long_setup_produces_exactly_one_signal_on_the_right_candle():
    longs, shorts, decisions, _ = run(BASE)
    assert shorts == []
    assert len(longs) == 1
    s = longs[0]
    assert s.index == 19
    assert (s.zone_low, s.zone_high) == (94, 97)
    assert s.swept_level == 95 and s.choch_level == 104
    assert s.stop < 94                                    # beyond the sweep wick, with a buffer
    assert "swept swing low 95" in s.explanation and "order block 94-97" in s.explanation
    assert [d for _, d in decisions if d.outcome == "accepted"][0].index == 19


def test_no_signal_is_possible_before_each_stage_completes():
    # cutting the chart before the CHoCH, before the retest, and at the rejection candle itself
    for end, expected in [(16, 0), (19, 0), (20, 1)]:
        longs, _, _, _ = run(BASE[:end])
        assert len(longs) == expected, f"expected {expected} signals with {end} candles"


def test_signal_is_not_repeated_when_price_revisits_the_zone():
    revisit = BASE + [(103, 103, 96, 98), (98, 99.5, 95.5, 99.2), (99.2, 100, 98, 99.8)]
    longs, _, _, _ = run(revisit)
    assert len(longs) == 1


def test_rejection_fails_if_the_touch_candle_does_not_close_back_above_the_zone():
    weak = list(BASE)
    weak[19] = (98.5, 99, 96, 96.5)                       # touches the zone, closes inside it
    weak[20] = (96.5, 97, 95.5, 96.0)                     # still inside
    weak[21] = (96, 96.5, 95.4, 95.9)                     # still inside: window of 2 candles runs out
    longs, _, decisions, _ = run(weak)
    assert longs == []
    assert any("no_rejection" in d.reason for _, d in decisions)


def test_closing_below_the_order_block_invalidates_the_setup():
    broken = list(BASE)
    broken[19] = (98.5, 99, 92, 93)                       # closes below the zone low (94)
    longs, _, decisions, _ = run(broken)
    assert longs == []
    assert any("ob_invalidated" in d.reason for _, d in decisions)


def test_bearish_higher_timeframe_bias_blocks_the_long_setup_and_is_counted():
    longs, shorts, _, stats = run(BASE, bias_value=-1)
    assert longs == []
    assert stats["sweeps_against_htf_bias"] >= 1


def test_neutral_bias_blocks_everything():
    longs, shorts, _, _ = run(BASE, bias_value=0)
    assert longs == [] and shorts == []


def test_bias_flip_midway_cancels_the_setup():
    arr = np.array(BASE, dtype=float)
    o, h, l, c = arr.T
    bias = np.ones(len(c), dtype=int)
    bias[17:] = 0                                         # bias disappears after the CHoCH
    longs, _, decisions, _ = detect_setups(o, h, l, c, average_true_range(h, l, c, 3), bias, SetupConfig(swing_length=2))
    assert longs == []
    assert any("htf_bias_changed" in d.reason for _, d in decisions)


def test_short_setup_is_the_exact_mirror_of_the_long_setup():
    mirrored = [(-o, -l, -h, -c) for (o, h, l, c) in BASE]            # flip the whole chart upside down
    longs, shorts, _, _ = run(mirrored, bias_value=-1)
    assert longs == [] and len(shorts) == 1
    s = shorts[0]
    assert s.index == 19
    assert (s.zone_low, s.zone_high) == (-97, -94)
    assert s.stop > s.zone_high                                         # stop sits above the zone for a short
    assert "swept swing high" in s.explanation and "upper wick" in s.explanation


def test_stop_too_tight_and_too_wide_are_rejected_with_reasons():
    longs, _, decisions, _ = run(BASE, min_stop_atr=50, max_stop_atr=100)
    assert longs == [] and any("stop_too_tight" in d.reason for _, d in decisions)
    longs, _, decisions, _ = run(BASE, max_stop_atr=0.5, min_stop_atr=0.1)
    assert longs == [] and any("stop_too_wide" in d.reason for _, d in decisions)


def test_timeouts_cancel_stale_setups():
    longs, _, decisions, _ = run(BASE, max_bars_choch_to_retest=1)
    assert longs == [] and any("retest_timeout" in d.reason for _, d in decisions)
    longs, _, decisions, _ = run(BASE, max_bars_sweep_to_choch=1)
    assert longs == [] and any("choch_timeout" in d.reason for _, d in decisions)


def test_a_sweep_needs_a_close_back_above_the_level():
    closed_below = list(BASE)
    closed_below[13] = (96.5, 97, 94, 94.5)               # wicks below 95 and CLOSES below: a real break, not a sweep
    longs, _, _, _ = run(closed_below)
    assert longs == []


def test_invalid_configuration_is_rejected():
    import pytest
    from engine.errors import ConfigError
    for bad in ({"rr": 1.5}, {"swing_length": 0}, {"min_wick_ratio": 2}, {"min_stop_atr": 5, "max_stop_atr": 1}):
        with pytest.raises(ConfigError):
            SetupConfig(**bad).validate()
