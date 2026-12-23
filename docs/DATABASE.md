# Database (Supabase / PostgreSQL)

## Status
- **Schema and row-level security: implemented and tested on a real local PostgreSQL 16** (35 tests, plus a mutation check proving the tests fail when a policy is weakened).
- **Not run against a hosted Supabase project** (no credentials were available). Supabase's own `auth` schema is imitated by `supabase/tests/supabase_shim.sql` for tests only.
- **The running API does not use these tables yet.** It keeps per-user records as JSON files and candles as Parquet under `DATA_DIR/users/<id>/`. A Supabase-backed repository is *not implemented*. The migrations are ready for it, and candles would stay in Parquet either way.

## Migrations (apply in order, in the Supabase SQL editor or `supabase db push`)
| File | Contents |
|---|---|
| 0001_helpers.sql | updated_at trigger, shared helpers |
| 0002_profiles_preferences.sql | profiles, user_preferences (risk limits) |
| 0003_strategies.sql | strategies, strategy_parameters |
| 0004_backtests.sql | backtest_runs, backtest_summaries, trade_records |
| 0005_paper_trading.sql | paper_accounts, paper_orders, paper_positions |
| 0006_watchlists.sql | watchlists, watchlist_items |
| 0007_data_and_notifications.sql | market_datasets (metadata only), market_data_sources, notifications |
| 0008_new_user_setup.sql | creates a profile and preferences row at sign-up |
| 0009_row_level_security.sql | RLS on all 15 tables, 17 owner-only policies, grants |

## Security design
- Every table has RLS enabled. Policies are owner-only using `(select auth.uid())`.
- Composite foreign keys `(child_id, user_id) → parent(id, user_id)` stop a row from pointing at another user's parent.
- `anon` has no grants. `authenticated` gets only the operations needed.
- `market_data_sources.settings` has a CHECK that rejects keys that look like secrets. API keys belong in server environment variables.
- The sign-up trigger is `security definer` with `set search_path = ''`.

## Running the database tests (optional, needs PostgreSQL 14+)
```powershell
$env:AURA_TEST_PG_URL = "postgresql://postgres:YOURPASSWORD@127.0.0.1:5432/postgres"
python -m pytest supabase/tests -q
```
Without that variable the 35 tests are **skipped**, not passed. The tests create and drop their own temporary database.
