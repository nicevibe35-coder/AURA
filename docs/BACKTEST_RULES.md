# AURA backtester rules (research only, no real orders)

- Entry: open of the candle AFTER the signal candle, plus half spread and slippage against you.
- Sizing: risk_pct of current balance / ((stop distance + slippage) x contract size + commission per lot), rounded DOWN to the lot step. Trades needing less than the minimum lot are skipped and logged.
- Take profit: placed from the real fill price using the signal's RR.
- Stop and target are checked on the bid/ask side (spread applied). If both are reachable in one candle, the stop is assumed first. Gaps through the stop fill at the open.
- Time exit: close of the first candle at or after entry + max hold (default 8h). Open trades at the end of data are closed and flagged `end_of_data`.
- Limits: one position at a time; max 2 entries per UTC day. Every skipped signal is recorded with a reason.
- Costs are ASSUMED market defaults (engine/markets.py) unless overridden.
- Metrics use closed trades only; drawdown is closed-balance drawdown.
- Tests: `engine/tests/test_backtest.py` (hand-calculated expectations, accounting reconciliation, full-pipeline look-ahead check).
