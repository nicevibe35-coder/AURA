# Market data

AURA accepts three kinds of data; UI labels must preserve these distinctions.

1. **Verified terminal data**: OHLC or quote responses retrieved from an initialized MetaTrader 5 terminal.
2. **Uploaded historical data**: CSV files uploaded and validated by AURA.
3. **Synthetic test data**: generated only for automated tests or isolated demonstrations.

Twelve Data provider code exists but is not verified against a live account. It is not used as the fallback for MT5.

CSV timestamps are stored in UTC with candle-open or candle-close convention documented during upload. Invalid dates, invalid OHLC rows, duplicate timestamps and gaps are reported rather than silently repaired.

Historical coverage includes row count, start/end timestamps and missing candle estimates. A quote freshness value is shown only for a verified terminal response.
