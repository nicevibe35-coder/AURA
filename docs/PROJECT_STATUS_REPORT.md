# AURA Project Status Report

**Report date:** 23 December 2026
**Scope:** Repository implementation, tests, configuration, security boundaries, and launch readiness
**Overall assessment:** **Strong research prototype; not yet a production trading platform**

## 1. Executive summary

AURA is a working algorithmic-trading research workstation rather than a complete trading SaaS product. The repository contains a genuine Python engine, a FastAPI backend, a Next.js frontend, a PostgreSQL/Supabase schema, and a comprehensive test suite.

The core engine can already:

- load and validate uploaded candle CSV files;
- resample candles between supported timeframes;
- detect the repository's XAUUSD structure concepts;
- run rule-based backtests with position sizing and costs;
- rank grid-search optimisations using chronological train/test periods;
- replay stored candles in paper-trading mode;
- expose per-user API operations in demo or JWT-authenticated mode.

The frontend can already render the engine on four key workflows: **Data Sources, Backtesting, Optimisation, and Paper Trading**. It can also provide a polished sample preview across the full navigation.

However, most account-facing product areas remain browser-session demonstrations. Supabase storage and hosted authentication are not yet connected to the running application, and no market feed or broker adapter is implemented. AURA must remain explicitly treated as a research and paper-trading system.

## 2. What is implemented and working

### 2.1 Data ingestion and storage

The data layer supports CSV market candles and stores processed data as Parquet, with JSON metadata in a per-user local directory.

Implemented capabilities include:

- required OHLC column validation;
- UTC timestamp handling;
- timezone and timestamp-convention configuration;
- rejection of invalid, ambiguous, or out-of-order rows;
- duplicate removal;
- missing-bar and gap reporting;
- timeframe resampling;
- dataset metadata and quality reports;
- candle retrieval for the most recent stored bars;
- per-user dataset isolation;
- Twelve Data provider code written against the documented API.

The current engine store is local disk rather than Supabase or object storage. This is suitable for a single workstation or demo, but it is not a scalable hosted persistence solution.

### 2.2 Strategy engine

AURA has a pure Python strategy layer with separation between signal detection and trade simulation.

The implementation includes:

- multi-timeframe structure bias;
- sweep detection;
- change of character / structure-break logic;
- order-block selection;
- retest/rejection evaluation;
- setup and signal counts;
- no-trade reason reporting;
- look-ahead protection tests;
- a clearly documented interpretation of the strategy rules.

The strategy logic is not yet confirmed against a real fund, broker, or independent trading-model specification. The repository correctly warns that its interpretation of concepts such as sweep and CHoCH is not an external market truth.

### 2.3 Backtesting

The backtester is the strongest implemented engine area.

It supports:

- initial balance and risk-per-trade sizing;
- direction-aware stop and take-profit prices;
- fixed spread, slippage, and commission assumptions;
- maximum trades per day;
- maximum trade-hold duration;
- one-position-at-a-time logic;
- total and net P&L;
- R-multiple;
- win rate;
- profit factor;
- expectancy;
- maximum drawdown;
- consecutive-loss count;
- monthly P&L;
- equity curve;
- exit-reason reporting;
- skipped-signal reason reporting;
- trade and result export through the API/UI.

Tests cover sizing, costs, trigger ordering, gaps, hold limits, and hand-calculated result scenarios. There is no background execution queue; each backtest runs synchronously in the API request.

### 2.4 Optimisation

The optimisation service performs grid searches over strategy parameters.

Its safeguards include:

- chronological train/test splitting;
- ranking on the training period only;
- test-period metrics returned for inspection;
- an optimisation-combination limit;
- skipped-combination reporting;
- warnings for overfitting and insufficient samples;
- result persistence in local JSON.

The optimiser does not perform walk-forward validation, Monte Carlo analysis, transaction-cost randomisation, or robust parameter stability analysis.

### 2.5 Replay paper trading

Paper trading is a replay engine over stored candles. It uses the same backtest simulator rather than a separate implementation.

Verified behavior includes:

- account creation;
- replay cursor storage;
- advancement through stored candles;
- idempotent advancement when no new candles are available;
- trade creation and stored trade history;
- explicit `live_orders: false` reporting;
- disabled broker enforcement.

Paper trading is not a live feed and cannot place real orders.

### 2.6 API

FastAPI exposes health, dataset, strategy, backtest, optimisation, trade, analytics, paper-trading, and watchlist endpoints.

Notable implementation qualities include:

- Pydantic input validation;
- safe JSON error bodies;
- central engine-error handling;
- CORS configuration;
- demo and JWT authentication modes;
- a fixed demo user in local/demo mode;
- strict user-id derivation from verified JWT subject claims;
- CORS origins configurable by environment;
- local file isolation by user ID.

The API includes 38 API-level tests, as described by the repository, and 16 authentication tests for rejected tokens and claims.

### 2.7 Frontend

The Next.js frontend contains 13 application pages and 17 generated routes.

The UI provides:

- desktop and mobile layouts;
- light, dark, and system themes;
- responsive data tables;
- global search;
- notifications;
- loading, empty, and error states;
- dialog and toast interactions;
- CSV upload;
- strategy configuration;
- backtest panels;
- optimisation panels;
- paper-trading controls;
- sample trade history and journal interactions.

The real-engine/API views exist for:

1. Data Sources
2. Backtesting
3. Optimisation
4. Paper Trading

The remaining pages are intentionally marked or described as sample/session-only views.

### 2.8 Database design

Nine SQL migrations cover profiles, preferences, strategies, backtests, paper trading, watchlists, datasets, data sources, notifications, and RLS.

The database design includes:

- owner-only row-level security;
- composite user ownership on child records;
- a sign-up profile trigger;
- restricted anonymous grants;
- server-environment guidance for API secrets;
- a dedicated test shim for local PostgreSQL.

The SQL migration layer is more complete than the runtime integration. The running API does not read or write these tables.

### 2.9 Testing

Current local validation produced:

- **145 Python tests passed**
- **35 PostgreSQL-dependent tests skipped** because no test database URL was configured
- **15 frontend Vitest tests passed**
- **ESLint passed**
- **TypeScript type-check passed**
- **Next.js production build passed**

The Python warning set includes FastAPI/httpx deprecation and a short test HMAC key. These are test/configuration warnings, not confirmed runtime failures.

Repository-documented historical validation includes 180 PostgreSQL-backed tests in a Linux environment and 73 browser checks. Those broader results are not the result of this Windows run and should be treated as previously reported evidence, not current evidence.

## 3. What has more work or is incomplete

### 3.1 Supabase is not the running data store

The API stores datasets, strategies, backtests, watchlists, paper accounts, and analytics in local JSON/Parquet files. The migrations are not currently used by runtime repositories.

Required for hosted use:

- replace local repositories with Supabase/PostgreSQL repositories;
- implement migrations as deployment operations;
- decide whether candles remain in object storage or an external time-series store;
- migrate or provide export/import for local demo data;
- add indexes and query plans for growing datasets;
- handle row limits and pagination consistently;
- test real hosted Supabase JWT, JWKS, and sign-up behavior.

### 3.2 Hosted authentication is unverified

The frontend and backend include Supabase authentication code, but it has not been exercised against a real hosted Supabase project.

Known unresolved work includes:

- confirming the selected signing algorithm;
- confirming JWT secret versus asymmetric JWKS configuration;
- validating issuer/audience behavior;
- testing login, refresh, expiry, logout, and account recovery;
- testing backend startup with production environment variables;
- setting and validating hosted CORS origins;
- protecting against accidental use of demo mode in production.

### 3.3 Browser-session features are not persistent product features

The following areas are sample or local-browser implementations:

- Overview dashboard;
- Markets;
- Strategy Lab;
- Trade History;
- Analytics;
- Risk Management;
- Watchlist;
- Economic Calendar;
- Settings/profile/preferences;
- journal notes;
- in-memory backtest state;
- in-memory strategy state.

They need backend/API integration if they are to survive logout, browser refresh, or multi-device use. The current in-memory store is useful for demonstration but should not be described as the database-backed product.

### 3.4 Twelve Data integration is not live-tested

The provider adapter has implementation code but is not visibly usable through a completed provider workflow.

Required work:

- provider credentials and secret management;
- provider source UI;
- live-provider end-to-end tests;
- rate-limit and quota handling;
- retries and timeout policy;
- symbol/timeframe mapping validation;
- timezone and candle-convention verification;
- duplicate/partial-bar handling;
- provider outage and stale-data handling.

### 3.5 No live market feed

No WebSocket feed, streaming quote service, or real-time candle ingestion is implemented.

Before a real-time product can operate, AURA needs:

- a reliable regulated data provider;
- freshness and stale-price indicators;
- reconnect and replay behavior;
- server-side clock and candle closure handling;
- gap and exchange-calendar handling;
- observability and alerting.

### 3.6 No broker execution

The broker interface is deliberately disabled. It raises an error for every order operation.

Before live trading, a large and independent engineering/security effort is required:

- a reviewed broker adapter;
- explicit confirmation for every order;
- server-side risk checks;
- kill switches;
- max notional and daily-loss limits;
- position reconciliation;
- order, fill, reject, and partial-fill handling;
- idempotency and retry safety;
- broker outage behavior;
- emergency disable controls;
- audit logs;
- independent legal, compliance, and tax review.

### 3.7 Strategy and backtest realism

The engine makes assumptions that materially affect results:

- candles represent mid prices;
- costs are fixed assumptions, not broker-confirmed values;
- intrabar ambiguity assumes the stop is reached before the target;
- real spread/slippage changes over sessions and volatility;
- synthetic tests do not prove profitability;
- gaps and missing bars may be handled conservatively;
- symbol and session assumptions need independent validation.

A production research result should include real historical broker data, out-of-sample and walk-forward testing, parameter stability, slippage distributions, realistic commissions/swaps, and enough independent observation periods.

### 3.8 Performance and reliability

Backtests run inside one API request. There is no:

- background job queue;
- progress reporting;
- cancellation;
- retry;
- worker scaling;
- run isolation from API process limits;
- WebSocket/SSE updates;
- request-timeout policy for large grids;
- persistent run logs.

The current engine also relies on a local filesystem. This is a limitation for deployments with multiple replicas, server restarts, autoscaling, or ephemeral storage.

### 3.9 Security and operations hardening

The repository has good basic isolation and safe error handling, but further work is needed for production:

- secrets and signing-key rotation;
- rate limiting;
- abuse protection and upload limits;
- malware and file-size scanning;
- request tracing and structured audit logs;
- API metrics and alerting;
- secure backup and restore;
- database migration deployment controls;
- dependency and container scanning in CI;
- formal threat modelling;
- independent security review;
- privacy and data-retention policy.

## 4. Feature readiness matrix

| Area | Status | Readiness |
|---|---|---|
| CSV upload and validation | Implemented | Research-ready locally |
| Candle storage | Local Parquet + JSON | Demo/workstation-ready |
| Strategy detection | Implemented | Needs independent model validation |
| Backtest engine | Implemented | Suitable for research, not profit claims |
| Grid optimisation | Implemented | Needs walk-forward/stability work |
| Replay paper trading | Implemented | Functional with stored candles |
| FastAPI | Implemented | Needs production persistence/ops |
| Per-user API isolation | Implemented and tested locally | Good |
| Frontend shell and sample views | Implemented | Good |
| Real-engine frontend panels | Implemented | Needs hosted end-to-end validation |
| Supabase login | Implemented in code | Not tested on a hosted project |
| Supabase runtime storage | Not implemented | Major blocker for hosted SaaS |
| Live data feed | Not implemented | Major blocker for live research |
| Twelve Data live integration | Not tested | Requires credentials and workflow |
| Broker adapter | Deliberately disabled | Unimplemented by design |
| Live order execution | Not implemented | Must remain disabled |
| Background jobs | Not implemented | Needed for large jobs |
| Monitoring and backups | Not implemented | Needed before hosting |

## 5. Known limitations that should remain prominent

1. **No strategy is proven profitable.**
2. **No live broker connection exists.**
3. **No live price feed exists.**
4. **No real-time or live order endpoint exists.**
5. **Assumed costs may differ materially from a real broker.**
6. **Stop/target fill order is assumed in intrabar ambiguity.**
7. **Synthetic test data does not represent real market performance.**
8. **The Strategy Lab and many dashboard pages are sample/browser-session features.**
9. **The running API does not use the Supabase tables.**
10. **Hosted Supabase and Twelve Data have not been validated.**
11. **The public demo user shares demo storage if demo mode is used with multiple users.**
12. **Any live-trading claim requires independent validation and substantial additional controls.**

## 6. Recommended implementation roadmap

### Phase 1 — Correctness and data completion

- verify strategy interpretation with independent domain review;
- test against realistic broker-provided candles and fills;
- add larger real-world-data fixtures;
- improve partial-gap and corporate/session-calendar handling;
- document the exact candle and price conventions used.

### Phase 2 — Hosted MVP

- implement Supabase/PostgreSQL repositories;
- complete hosted Supabase sign-in testing;
- migrate Settings, Strategy Lab, Trade History, Watchlist, Analytics, Risk, and Calendar to API-backed data;
- add deployment configuration and secrets documentation;
- add backup/restore, migration checks, and health diagnostics.

### Phase 3 — Reliable research platform

- add background jobs for backtests and optimisation;
- add cancellation and progress updates;
- add large-file streaming and provider polling;
- add pagination and server-side trade aggregation;
- add monitoring, metrics, error budgets, and audit logs;
- add rate limits and upload limits.

### Phase 4 — Live market integration

- implement and verify a provider's market-feed adapter;
- add stale-data checks and provider outage handling;
- run a long forward paper-trading period;
- build independent reconciliation and broker feed monitors;
- conduct a complete security, compliance, and legal review.

### Phase 5 — Live trading, only if separately authorised

- implement broker-specific adapter and sandbox tests;
- add confirmations, kill switches, server-side limits, and emergency controls;
- enforce idempotency and reconciled order state;
- restrict by role, environment, and explicit approval;
- retain immutable audit logs;
- deploy only after independent code, risk, security, and operational reviews.

## 7. Recommended acceptance gates

AURA should not be called production-ready until it passes these gates:

### Research gate

- real broker or exchange candle data;
- realistic spread/slippage/commission modelling;
- out-of-sample and walk-forward evidence;
- parameter stability and sensitivity reports;
- independent strategy-specification review;
- no use of unverified assumptions in user-facing claims.

### Hosted application gate

- hosted Supabase authentication verified;
- runtime Supabase repositories implemented;
- cross-user isolation tested in the hosted database;
- secrets absent from the frontend;
- production demo mode blocked;
- backups and migration rollback tested;
- browser, API, and database smoke tests run in CI.

### Operations gate

- upload limits and rate limits;
- structured logs and traces;
- API metrics and alerts;
- job cancellation and restart behavior;
- backup restore test;
- incident and kill-switch procedures;
- dependency and security scanning.

### Live trading gate

- independent security review;
- broker sandbox and reconciliation completed;
- server-side risk controls tested under failure;
- manual and automatic kill switches;
- user confirmations and audit trail;
- legal/tax/compliance review;
- no claims of profit or guaranteed performance.

## 8. Bottom line

AURA already demonstrates the complete shape of a disciplined trading research application:

- data in;
- strategy logic;
- backtesting;
- optimisation;
- replay paper trading;
- results and UI.

The next responsible milestone is a **persistent, hosted research MVP**, not live trading. The highest-priority work is to replace local runtime storage with Supabase repositories, validate hosted authentication and provider integrations, and integrate the remaining browser-session pages with the API.

Live trading should remain disabled until the strategy, costs, data, risk controls, broker integration, operations, and independent review have all passed their own acceptance gates.
