# Architecture

```
Browser (Next.js, apps/web)  ──HTTP + Supabase access token──▶  FastAPI (apps/api)  ──imports──▶  engine/ (pure Python)
        │                                                              │                            data, strategies,
        └── Supabase JS (login only, anon key)                         └── per-user files on disk    backtest, optimise
                                                                           data/users/<user id>/
```

## Layers
- **engine/** has no web code. `data/` (CSV loader, quality report, resampling, Parquet+DuckDB store, provider adapter),
  `strategies/` (signal detection only), `backtest/` (trade simulation only), `optimise/` (grid search), `broker/` (disabled stub), `markets.py`.
  A strategy never opens trades; the simulator never looks for setups. This keeps look-ahead bugs findable.
- **apps/api** is a thin layer: authentication, validation (Pydantic), per-user storage, and calling the engine.
- **apps/web** shows results. Frontend maths in `lib/stats.ts` is for the sample preview only. Real-engine screens show the numbers the API returns.
- **supabase/** holds the schema and RLS policies. See DATABASE.md for what is and is not wired.

## Authentication and isolation
- `AUTH_MODE=jwt`: the API verifies the Supabase access token (HS256 with the JWT secret, or ES256/RS256 via the project's JWKS). The user id comes only from the verified `sub` claim. Request bodies cannot set a user id.
- `AUTH_MODE=demo`: one fixed demo user, only when `ENVIRONMENT` is not `production` (the app refuses to start otherwise).
- Every file path is built from the verified user id (validated against a strict pattern), so one user cannot reach another user's data. Covered by cross-user tests for datasets, strategies, backtests, trades, analytics and paper accounts.

## Data rules
- Candles are stored as Parquet on local disk, never in Supabase. Timestamps are candle OPEN times in UTC.
- Invalid rows are rejected and counted, never repaired. Ambiguous dates and non-existent daylight-saving times are refused.

## No-live-trading guarantees
- `engine/broker/interface.py`: `DisabledBroker` raises `LiveTradingDisabledError` for every call. No module imports a broker SDK.
- Paper trading is a replay over stored candles using the backtest simulator. It has no network access to any market.
- `LIVE_TRADING_ENABLED` exists only to be reported by `/health`; no code path acts on it.
- `/api/mt5` is read-only. It returns verified terminal status or an explicit unavailable state and has no order-placement methods.
