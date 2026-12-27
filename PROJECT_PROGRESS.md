# AURA Project Progress

Last updated: 26 December 2026

## Implemented

- FastAPI backend with per-user demo/JWT authentication and local JSON/Parquet data storage.
- Python candle loading, strategy, backtest, optimisation and replay paper-trading engines.
- Next.js application shell with Overview, AI Command Center, Market Explorer, Charts, Strategy Lab,
  Backtesting, Paper Trading, Analytics, Risk Center, History and Settings navigation.
- Server-side Gemini integration with structured output validation and evidence-field checks.
- SOL/USD as a supported structural market; no live Solana quote or provider is implied.
- Supabase migration set and generated `supabase/AURA_COMPLETE_SETUP.sql`.
- Setup documentation for Supabase, Gemini and deployment.
- Read-only MetaTrader 5 adapter added with package/terminal status, symbol discovery, quote and historical candle endpoints.
- MT5 Connection navigation added; real terminal connectivity is not claimed unless initialization succeeds.
- Gemini AI conversations are stored in per-user local history and a Supabase migration with RLS is included.

## Verified locally

- Existing Python and frontend test suites.
- ESLint, TypeScript checking and Next.js build.
- Local demo API behavior.
- Gemini unit/provider-mapping tests and AI history endpoint tests.
- MT5 package/terminal absence behavior and live endpoint smoke test.
- 156 Python tests passed; 35 database tests skipped without a test database URL.
- 18 frontend Vitest tests passed; ESLint and TypeScript passed; production build passed.

## External verification status

- Gemini key is not present in the inspected backend environment file, so no live Gemini request was made.
- MetaTrader5 package is not available in the current Windows environment, and no MT5 terminal was available for a real connection test.
- Supabase is not hosted/runtime-connected in this worktree.

## Not connected

- Hosted Supabase authentication and runtime Supabase repositories.
- Gemini live-provider success (requires `GEMINI_API_KEY`).
- MetaTrader 5 live-terminal verification (official package not available from the current package index; terminal and broker account required).
- Twelve Data or another live market feed.
- Live broker, wallet signing or real order execution.

## Next milestones

1. Replace local runtime repositories with Supabase/PostgreSQL repositories.
2. Add verified hosted authentication and RLS testing.
3. Integrate a provider-backed, timestamped Solana market feed.
4. Convert remaining browser-session features to persistent APIs.
5. Add background jobs and progress reporting for larger backtests and optimisations.
