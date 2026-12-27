# AURA Project Report

**Report date:** 27 December 2026  
**Verification date:** 27 December 2026 (Windows local run)
**Project:** AURA algorithmic trading research platform  
**Overall status:** Strong local research prototype; not a hosted SaaS product and not a live-trading system

## 1. Executive summary

AURA is an end-to-end trading research application. It has a real Python engine, a FastAPI backend, a Next.js/React frontend, PostgreSQL/Supabase SQL migrations, and automated tests.

The implemented engine can:

- load and validate candle CSV files;
- detect data gaps and timezone issues;
- resample supported timeframes;
- detect the project's XAUUSD/SOLUSD-style structure concepts;
- run rule-based backtests with position sizing and costs;
- perform a chronological train/test grid optimisation;
- replay stored candles through a paper-trading account;
- expose all of this through a per-user API.

The application should be described as a **research and paper-trading workstation**. It does not place real orders, connect to a live broker, provide a live market feed, or prove that a strategy is profitable.

## 2. Technology stack

| Area | Technology |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS, Recharts |
| Backend | Python, FastAPI, Pydantic |
| Engine | pandas, NumPy, DuckDB, PyArrow |
| Authentication | Supabase Auth access tokens or demo mode |
| Database design | PostgreSQL and Supabase migrations with RLS |
| Current runtime storage | Local JSON files and Parquet data files |
| Optional integrations | Gemini, Twelve Data adapter, MetaTrader 5 read-only adapter |

## 3. How the app works

### 3.1 Request flow

```text
Browser
  -> Next.js pages
  -> FastAPI /api endpoints
  -> Verified demo/JWT user identity
  -> Per-user JSON/Parquet repository
  -> Pure Python engine
  -> Backtest, optimisation or paper-trading result
  -> JSON response
  -> React UI
```

The frontend sends a Supabase access token when hosted JWT sign-in is configured. In demo mode, it sends no token and the API assigns a fixed local demo user.

### 3.2 Data Sources

1. The user uploads a candle CSV.
2. The backend validates the required timestamp/OHLC columns.
3. The timezone and timestamp convention are applied.
4. Rows are checked for duplicates, invalid values, ambiguous times and ordering.
5. Valid candles are resampled and stored as UTC Parquet files.
6. A quality report records rejected rows, duplicates, gaps and missing bars.

The candle data is isolated by the verified user ID. Invalid input is rejected rather than silently repaired.

### 3.3 Strategy Lab

The strategy layer detects:

- higher-timeframe structure bias;
- liquidity sweeps;
- change-of-character or structure breaks;
- order blocks;
- retests;
- candle rejection;
- setup eligibility and no-trade reasons.

Strategy configuration is stored separately from trade simulation. Signal detection never creates orders, and the simulator never searches for setups.

### 3.4 Backtesting

1. The user selects a strategy and stored dataset.
2. The backtester applies risk, cost and execution settings.
3. One position is held at a time.
4. Entry size is calculated from balance, risk percentage and stop distance.
5. Fixed spread, slippage and commission assumptions are applied.
6. Stop/target, maximum hold time and daily trade limits are enforced.
7. The engine returns trades, equity, monthly P&L, metrics and skipped-signal reasons.

The backtest runs synchronously inside the API request. It does not use a background job queue.

### 3.5 Optimisation

The optimiser runs a parameter grid search over a chronological train/test split.

- Ranking uses the training period only.
- Test-period metrics are returned for inspection.
- Combination limits and skipped-combination reporting prevent uncontrolled jobs.
- Warnings are included for overfitting and insufficient samples.

It does not currently perform walk-forward validation or Monte Carlo analysis.

### 3.6 Paper trading

Paper trading is a replay engine over stored candles. It:

- creates a replay account;
- advances through stored candles;
- uses the same simulator as backtesting;
- stores trades and run history;
- avoids duplicate advances when no new candles exist;
- reports `live_orders: false`.

Paper trading is not a live feed and cannot place real orders.

### 3.7 Frontend

The navigation contains:

- Overview;
- AI Command Center;
- Market Explorer;
- Charts;
- Strategy Lab;
- Backtesting;
- Paper Trading;
- Analytics;
- Risk Center;
- History;
- MT5 Connection;
- Settings.

The real-engine workflows for data, strategies, backtesting, optimisation and paper trading are API-backed. The AI Command Center is also API-backed, while the MT5 page reports live package/terminal status but does not place orders. Many overview, analytics, risk, history, watchlist and settings views use sample or browser-session data and reset when the browser state is cleared or the page is reloaded.

## 4. What is implemented

| Capability | Status |
|---|---|
| CSV upload and validation | Implemented locally |
| UTC candle storage and resampling | Implemented locally |
| Parquet/DuckDB data store | Implemented locally |
| Per-user file isolation | Implemented and tested |
| Strategy detection | Implemented |
| Backtest engine | Implemented |
| Grid optimisation | Implemented |
| Replay paper trading | Implemented |
| FastAPI routes | Implemented |
| Demo and JWT authentication modes | Implemented |
| Supabase login UI | Implemented in code, not live-tested |
| Gemini backend integration | Implemented with structured responses and tests; live key/provider not verified |
| MT5 read-only/status adapter | Implemented with package, terminal, quote and candle endpoints; live terminal not verified |
| Next.js UI and real-engine screens | Implemented |
| Supabase runtime repositories | Not implemented |
| Live data feed | Not implemented |
| Twelve Data live workflow | Not live-tested |
| Broker order placement | Deliberately disabled |
| Background jobs | Not implemented |
| Production monitoring/backups | Not implemented |

## 5. Verified quality

Current Windows local verification:

- **156 Python tests passed** and **35 PostgreSQL-dependent tests skipped** because `AURA_TEST_PG_URL` was not configured;
- **18 frontend Vitest tests passed** across 4 test files;
- **ESLint passed**;
- **TypeScript type-check passed**;
- **Next.js production build passed** and generated **21 application routes**;
- both suites pass with **2 Python warnings**: FastAPI/httpx `TestClient` deprecation and a short test HMAC key.

Repository documentation also reports a prior Linux run with local PostgreSQL: **180 tests passed**. It reports 56/56 sample-browser checks and 17/17 real-engine browser checks, but those browser suites were not rerun in this Windows verification.

Important tested behaviors include:

- no-look-ahead protections;
- hand-calculated backtest mathematics;
- rejected auth tokens and claims;
- cross-user API isolation;
- PostgreSQL row-level security;
- paper-trading replay behavior.
- Gemini structured-output validation and provider failure mapping are covered by tests.
- MT5 package and endpoint absence behavior is covered; it does not claim a live terminal connection.

## 6. Known risks and limitations

1. **No strategy is proven profitable.**
2. **No live broker connection or order endpoint exists.**
3. **No live market feed exists.**
4. Candle data is stored locally, not in Supabase.
5. Many UI pages are sample/browser-session demonstrations.
6. Twelve Data is an untested provider adapter.
7. Hosted Supabase authentication and JWKS have not been verified against a live project.
8. Gemini is implemented and unit-tested, but a real key and live provider response have not been verified.
9. MT5 status and read-only endpoints are implemented, but the package and terminal have not been live-verified in this environment.
10. Costs and intrabar stop/target order assumptions may differ materially from a real broker.
11. Backtests run inside one API request and have no progress, cancellation or background-worker support.
12. Synthetic test data does not represent real market profitability.

## 7. What you have to do

### Priority 1: Get a dependable local baseline

- [ ] Run the backend with `.\.venv\Scripts\Activate.ps1`.
- [ ] Copy `.env.example` to `.env` and keep demo mode for local use.
- [ ] Run the API on port 8000.
- [ ] Copy the environment example to `apps\web\.env.local`.
- [ ] Run the frontend on port 3000.
- [ ] Run Python tests.
- [ ] Run frontend lint, type-check, unit tests and build.
- [ ] Upload a real, broker-exported CSV and inspect rejected, duplicate and gap counts.
- [ ] Independently review the implemented sweep, CHoCH, order-block and fill assumptions.

### Priority 2: Complete hosted persistence

- [ ] Create a Supabase project.
- [ ] Apply all migrations or `supabase/AURA_COMPLETE_SETUP.sql`.
- [ ] Replace local JSON/Parquet runtime repositories with Supabase/PostgreSQL repositories.
- [ ] Decide where large candle datasets should live, such as object storage or a time-series store.
- [ ] Move remaining browser-session features to backend APIs:
  - [ ] Overview
  - [ ] Strategy Lab
  - [ ] Watchlist
  - [ ] Trade History
  - [ ] Analytics
  - [ ] Risk
  - [ ] Calendar
  - [ ] Settings and profile preferences
- [ ] Add data export/import or migration for existing demo data.
- [ ] Add pagination, indexes and database query limits.
- [ ] Test cross-user isolation against a real hosted database.

### Priority 3: Verify hosted authentication

- [ ] Configure `AUTH_MODE=jwt` on the backend.
- [ ] Configure the Supabase signing key or JWKS URL correctly.
- [ ] Configure the frontend URL and anon key.
- [ ] Test sign-up, login, refresh, expiry and logout.
- [ ] Test token issuer/audience and account recovery behavior.
- [ ] Confirm production refuses demo mode.
- [ ] Add explicit production CORS origins.
- [ ] Never expose the service-role key or JWT secret in the frontend.

### Priority 4: Complete optional integrations

#### Gemini

- [ ] Set `GEMINI_API_KEY` on the server.
- [ ] Set a valid `GEMINI_MODEL`.
- [ ] Restart the API.
- [ ] Verify `/api/ai/explain` and AI Command Center with a real request.

#### Twelve Data

- [ ] Obtain a provider key and verify quota limits.
- [ ] Connect the provider to the Data Sources workflow.
- [ ] Run live-provider tests.
- [ ] Verify symbol/timeframe/UTC conventions.
- [ ] Add retries, timeouts and partial-bar handling.

#### MetaTrader 5

- [ ] Confirm whether `MetaTrader5` is absent or present in the deployment environment.
- [ ] Install a supported official Python package on Windows.
- [ ] Install MetaTrader 5 and sign in to the terminal.
- [ ] Set `MT5_TERMINAL_PATH` if required.
- [ ] Verify `/api/mt5/status`.
- [ ] Validate symbols, quotes and historical candles.
- [ ] Do not add order placement unless separately authorized and reviewed.

### Priority 5: Improve research validity

- [ ] Obtain sufficiently long, broker-representative candle data.
- [ ] Replace assumed spreads/slippage/commission with broker-confirmed values.
- [ ] Model realistic intrabar fill order and gap behavior.
- [ ] Add out-of-sample and walk-forward validation.
- [ ] Add parameter sensitivity and stability reports.
- [ ] Add Monte Carlo or transaction-cost sensitivity analysis.
- [ ] Document which result metrics are suitable for decisions and which are not.
- [ ] Have the strategy reviewed independently against the written specification.

### Priority 6: Add production reliability

- [ ] Add background jobs for long backtests and optimisations.
- [ ] Add job progress, cancellation and retry behavior.
- [ ] Add upload size limits and provider/API rate limits.
- [ ] Add metrics, traces and structured audit logs.
- [ ] Add automated backups and a restore test.
- [ ] Configure migration deployment and rollback procedures.
- [ ] Add dependency and container vulnerability scanning.
- [ ] Add health checks for database, data storage and provider state.
- [ ] Define incident response and emergency-disable procedures.

### Priority 7: Live trading gate

Do not begin live trading until the previous gates are complete and all of these are independently reviewed:

- [ ] Broker sandbox and account reconciliation;
- [ ] Server-side daily-loss, maximum-notional and kill-switch limits;
- [ ] Explicit user confirmations for orders;
- [ ] Idempotent order submission and retry handling;
- [ ] Fill, reject and partial-fill handling;
- [ ] Position and balance reconciliation;
- [ ] Broker outage and stale-data handling;
- [ ] Immutable audit logs;
- [ ] Independent security review;
- [ ] Independent strategy/risk review;
- [ ] Legal, compliance and tax review;
- [ ] No-profit-guarantee and risk-disclosure review.

## 8. Recommended milestones

### Milestone A: Reliable local application

Run all engines locally, verify tests, validate real CSV data and document repeatable setup.

### Milestone B: Hosted research MVP

Add real Supabase authentication and runtime persistence. Convert the remaining core product areas to APIs.

### Milestone C: Reliable research platform

Add background jobs, monitoring, provider integration and realistic research validation.

### Milestone D: Read-only live market integration

Add a verified live-feed or broker-terminal market-data path while keeping order execution disabled.

### Milestone E: Live trading, only with separate approval

Implement and independently validate a broker adapter, risk controls, reconciliation and operational procedures.

## 9. Bottom line

AURA already has the structure of a complete research workstation:

- candle data in;
- strategy detection;
- backtesting;
- optimisation;
- replay paper trading;
- results and UI.

The next responsible milestone is a **persistent, hosted research MVP**, not live trading. The highest-priority tasks are Supabase runtime storage, hosted authentication verification, provider integration validation and conversion of the remaining sample pages to persistent APIs.
