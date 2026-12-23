# AURA: algorithmic trading research platform

AURA is a **research and paper-trading** workstation. It loads candle data you provide, runs a rule-based
multi-timeframe strategy, backtests it with costs and risk rules, optimises it with a train/test split,
replays it as paper trading, and shows the results.

> **It never places real orders.** The broker adapter is a stub that raises an error if anything calls it, there is
> no broker connection and no live price feed. Nothing here is financial advice, and no result shown is evidence
> that a strategy will make money.

First market: **XAUUSD** (4H/1H structure bias, 15M/5M execution, 1% risk, minimum 2:1 reward-to-risk,
max 2 trades/day, 8h max hold). Nine other USD-quoted markets are defined with *assumed* costs.

## What works (and how well it is verified)

| Area | Status | Evidence |
|---|---|---|
| Market data: CSV validation, UTC, gaps, resampling, Parquet/DuckDB store | Implemented, tested | 45 automated tests |
| Strategy engine (sweep, CHoCH, order block, retest, rejection, HTF bias) | Implemented, tested | 28 tests including look-ahead checks |
| Backtester (sizing, costs, SL/TP, max-hold, daily limit, metrics) | Implemented, tested | 23 tests with hand-calculated values |
| Grid optimiser with chronological train/test split | Implemented, tested | 8 tests |
| Replay paper trading (stored candles, same simulator) | Implemented, tested | API tests |
| FastAPI backend, per-user isolation, JWT verification | Implemented, tested locally | 38 API tests including cross-user isolation and 16 auth tests |
| Database schema + row-level security | Implemented, tested on a real local PostgreSQL 16 | 35 RLS tests |
| Frontend (13 pages, light/dark, real-engine screens) | Implemented, tested | lint, type check, build, 15 unit tests, 73 browser checks |
| Supabase sign-in (login page, auth gate, token to API) | Implemented, **NOT tested against a real Supabase project** | needs your credentials |
| Twelve Data provider | Written from docs, **NOT tested against the live API** | needs a key |
| Supabase-backed storage | **Not implemented.** The API stores per-user data on local disk | see docs/DATABASE.md |
| Live price feed, real broker execution | **Not implemented, by design** | |

More detail and the exact commands: [docs/SETUP.md](docs/SETUP.md), [docs/TESTING.md](docs/TESTING.md).
Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/STRATEGY_RULES.md](docs/STRATEGY_RULES.md),
[docs/BACKTEST_RULES.md](docs/BACKTEST_RULES.md), [docs/API.md](docs/API.md), [docs/DATABASE.md](docs/DATABASE.md).

## Honest limitations

- Most of the *sample preview* pages (Overview, Markets, Strategy Lab, Trade History, Analytics, Risk, Watchlist, Calendar, Settings) still show clearly labelled SAMPLE data. Only Data Sources, Backtesting, Optimisation and Paper Trading have a "Real engine" mode.
- Costs (spread, slippage, commission) are assumptions. Candles are treated as mid prices. Intrabar order is unknown, so the stop is assumed to hit first.
- Backtests run inside the web request (no background jobs). The limit is 600,000 candles per run.
- Strategy interpretations (what exactly counts as a sweep or CHoCH) are my reading of the brief and are written down in docs/STRATEGY_RULES.md. Check them against your own definition.
- The synthetic data used in tests is a random walk. Results on it mean nothing about markets.

## Before ANY live trading would be responsible

None of this is built, and it should not be rushed: out-of-sample and walk-forward validation on real broker data of
sufficient length, your broker's real spread/commission/swap, a live data feed with monitoring, a real broker
adapter behind explicit confirmations, kill-switches and daily loss limits enforced server-side, an independent code
and security review, a long forward paper-trading period, and your own legal/tax advice.
