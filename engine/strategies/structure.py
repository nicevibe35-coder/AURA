"""Market structure building blocks: swing points, trend bias and ATR. Pure functions on numpy arrays.

Look-ahead rule used everywhere: a swing point at candle i needs `k` candles on each side, so it only
becomes KNOWN at candle i+k. Callers must not use a swing before that candle.
"""
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view


def find_swings(high: np.ndarray, low: np.ndarray, k: int) -> tuple[np.ndarray, np.ndarray]:
    """Return boolean arrays (is_swing_high, is_swing_low).

    Swing high at i: high[i] is STRICTLY greater than the k highs before it and the k highs after it.
    Swing low at i: low[i] is STRICTLY lower than the k lows on each side. Equal values do not count.
    """
    n = len(high)
    is_high = np.zeros(n, dtype=bool)
    is_low = np.zeros(n, dtype=bool)
    if k < 1 or n < 2 * k + 1:
        return is_high, is_low
    hw = sliding_window_view(high, 2 * k + 1)
    is_high[k : n - k] = hw[:, k] > np.delete(hw, k, axis=1).max(axis=1)
    lw = sliding_window_view(low, 2 * k + 1)
    is_low[k : n - k] = lw[:, k] < np.delete(lw, k, axis=1).min(axis=1)
    return is_high, is_low


def structure_bias(high: np.ndarray, low: np.ndarray, k: int) -> np.ndarray:
    """Trend bias after each candle, using only swings already confirmed by that candle.

    +1 (bullish): the last two swing highs are rising AND the last two swing lows are rising (HH and HL).
    -1 (bearish): both falling (LH and LL).
     0 (neutral): anything else, or fewer than two swings of each kind so far.
    """
    n = len(high)
    is_high, is_low = find_swings(high, low, k)
    bias = np.zeros(n, dtype=np.int8)
    highs: list[float] = []
    lows: list[float] = []
    for t in range(n):
        i = t - k
        if i >= 0:
            if is_high[i]:
                highs.append(float(high[i]))
            if is_low[i]:
                lows.append(float(low[i]))
        if len(highs) >= 2 and len(lows) >= 2:
            if highs[-1] > highs[-2] and lows[-1] > lows[-2]:
                bias[t] = 1
            elif highs[-1] < highs[-2] and lows[-1] < lows[-2]:
                bias[t] = -1
    return bias


def average_true_range(high: np.ndarray, low: np.ndarray, close: np.ndarray, period: int) -> np.ndarray:
    """Simple moving average of true range. NaN until `period` candles exist. Uses only candles up to and including t."""
    n = len(high)
    tr = np.empty(n)
    if n == 0:
        return tr
    tr[0] = high[0] - low[0]
    if n > 1:
        prev_close = close[:-1]
        tr[1:] = np.maximum.reduce([high[1:] - low[1:], np.abs(high[1:] - prev_close), np.abs(low[1:] - prev_close)])
    atr = np.full(n, np.nan)
    if n >= period:
        csum = np.cumsum(np.insert(tr, 0, 0.0))
        atr[period - 1 :] = (csum[period:] - csum[:-period]) / period
    return atr
