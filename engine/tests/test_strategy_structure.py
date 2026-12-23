import numpy as np
import pytest

from engine.strategies.structure import average_true_range, find_swings, structure_bias


def test_swing_points_need_strictly_higher_neighbours_on_both_sides():
    high = np.array([1, 2, 5, 2, 1, 2, 3, 3, 2, 1], dtype=float)
    low = high - 1
    is_high, is_low = find_swings(high, low, 2)
    assert list(np.flatnonzero(is_high)) == [2]          # the equal pair 3,3 is not a swing
    assert list(np.flatnonzero(is_low)) == [4]


def test_swing_needs_k_candles_after_it_so_the_edge_has_none():
    high = np.array([1, 2, 3, 4, 5], dtype=float)
    is_high, _ = find_swings(high, high - 1, 2)
    assert not is_high.any()                              # rising to the last candle: nothing confirmed


def test_bias_is_bullish_with_higher_highs_and_higher_lows():
    # zig-zag with rising peaks and rising troughs
    peaks, troughs = [10, 14, 18, 22], [5, 8, 11, 14]
    series = []
    for p, t in zip(peaks, troughs):
        series += [t + 1, t, t + 1, (t + p) / 2, p - 1, p, p - 1, (t + p) / 2]
    high = np.array(series, dtype=float) + 0.5
    low = np.array(series, dtype=float) - 0.5
    bias = structure_bias(high, low, 2)
    assert bias[-1] == 1
    assert structure_bias(-low, -high, 2)[-1] == -1       # mirrored data is bearish


def test_bias_is_neutral_with_too_few_swings():
    high = np.array([1, 2, 3, 2, 1, 2, 3], dtype=float)
    assert (structure_bias(high, high - 1, 2) == 0).all()


def test_bias_never_uses_future_candles():
    rng = np.random.default_rng(7)
    walk = np.cumsum(rng.normal(0, 1, 400)) + 100
    high, low = walk + 0.5, walk - 0.5
    full = structure_bias(high, low, 2)
    for cut in (60, 150, 233, 399):
        partial = structure_bias(high[: cut + 1], low[: cut + 1], 2)
        assert (partial == full[: cut + 1]).all(), f"bias changed when later candles were removed (cut={cut})"


def test_atr_uses_true_range_including_gaps_and_is_nan_until_ready():
    high = np.array([10, 12, 12, 20], dtype=float)
    low = np.array([9, 11, 11, 19], dtype=float)
    close = np.array([9.5, 11.5, 11.5, 19.5], dtype=float)
    atr = average_true_range(high, low, close, 2)
    assert np.isnan(atr[0])
    assert atr[1] == pytest.approx((1 + 2.5) / 2)         # tr0=1, tr1=max(1, |12-9.5|, |11-9.5|)=2.5
    assert atr[3] == pytest.approx((1 + 8.5) / 2)         # tr3=max(1, |20-11.5|, |19-11.5|)=8.5
