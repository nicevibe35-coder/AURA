# AURA strategy rules: XAUUSD multi-timeframe structure (research only)

These are the exact interpretations the code uses. They are my reading of the written brief, not
a proven edge. Nothing here has been shown to be profitable.

## Data and timing
- A candle timestamp is its OPEN time, UTC. A candle is only known once it has closed.
- Higher-timeframe (HTF) bars are anchored to 00:00 UTC. Only complete bars are used.
- Decision time = execution candle open + execution timeframe. An HTF bar is visible only if its
  close time is <= decision time.
- Entry is at the NEXT candle's open. The last candle in the data can never produce a trade.

## Swings and bias
- Swing high/low with length k: strictly higher/lower than k candles on each side. It is only
  known k candles later (index i+k), never earlier.
- HTF bias: +1 when the last two swing highs and lows are both rising, -1 when both falling, else 0.
- 4H sets the bias. 1H must agree with it or be neutral (configurable).

## Long setup (shorts are the same code on mirrored prices)
1. Sweep: a candle wicks below a live, unconsumed swing low and closes back above it. A level is
   consumed once any candle trades through it.
2. CHoCH: a close above the most recent confirmed swing high that is above the sweep candle's close.
3. Order block: the last bearish candle from the sweep candle through the CHoCH candle (full range).
4. Retest: a later low <= OB high. Invalidated if a candle closes below the OB low.
5. Rejection: within `rejection_window` candles of the first touch, a bullish candle closes above the
   OB high with lower-wick ratio >= `min_wick_ratio`.
6. Stop: lowest low since the sweep minus ATR x `stop_buffer_atr`. Stop distance must be between
   `min_stop_atr` and `max_stop_atr` ATRs. Take profit is placed by the backtester from the real
   entry using `rr` (minimum 2.0).
- Timeouts: sweep-to-CHoCH and CHoCH-to-retest windows are configurable; expired setups are dropped.
- Every rejected setup is recorded with a reason (Decision objects).

## Not in the signal detector (the backtester enforces these)
- Max 2 trades per day, one open position at a time, 1% risk, 8h max hold.

## Tests that guard these rules
- `test_strategy_setups.py`: hand-built charts for each stage, failures, timeouts, mirror.
- `test_strategy_lookahead.py`: cutting off or altering future candles must not change earlier signals.
