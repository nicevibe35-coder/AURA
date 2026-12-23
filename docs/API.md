# API (FastAPI, http://localhost:8000, interactive docs at /docs)

All `/api/*` routes need a user: a Supabase bearer token in `jwt` mode, nothing in `demo` mode. The user id is taken from
the verified token only. Errors are JSON: `{"error": "...", "message": "..."}`; validation errors add `issues: [{field, message}]` (submitted values are never echoed).
Codes: 401 unauthorised, 404 not found *or belongs to someone else*, 422 invalid input, 500 unexpected (details only in the server log).

| Method | Path | Purpose |
|---|---|---|
| GET | /health | status, `live_trading_enabled` (always false in practice) |
| GET | /api/data/markets | supported markets and ASSUMED costs |
| GET/POST | /api/data/datasets | list; upload CSV (`multipart`: file, symbol, source_timezone, timestamp_convention, timeframe?) |
| GET/DELETE | /api/data/datasets/{symbol}/{timeframe}/{source} | metadata incl. quality report; delete |
| GET | …/candles?limit= | last N stored candles |
| GET/POST | /api/strategies | list; create (config validated by the engine, unknown keys rejected) |
| GET | /api/strategies/defaults | default engine settings |
| GET/PATCH/DELETE | /api/strategies/{id} | PATCH of config bumps `version` |
| POST | /api/backtests | run synchronously and store. Body: strategy_id, dataset, start?, end?, settings |
| GET/DELETE | /api/backtests, /api/backtests/{id} | list summaries; full result (`include_trades=false` to skip trades) |
| POST/GET | /api/optimisations, /api/optimisations/{id} | grid search (max 200 combinations, 10 values per parameter); DELETE too |
| GET | /api/trades | trades across backtests: backtest_id, direction, outcome, limit, offset |
| GET | /api/analytics/trades | breakdowns by direction, weekday, hour, exit reason, R distribution |
| POST/GET/DELETE | /api/paper/accounts[/{id}] | replay paper accounts |
| POST | /api/paper/accounts/{id}/run | advance the replay (idempotent without new candles) |
| GET/POST/PUT/DELETE | /api/watchlists[/{id}] | watchlists of supported symbols |

Not implemented: background job queue/progress, WebSocket price feed, any order-placement endpoint.
