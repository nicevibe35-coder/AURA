# Owner setup checklist

## Required to run locally

- Run the FastAPI backend and Next.js frontend commands in `docs/DEPLOYMENT.md`.
- Keep the API and frontend environment files server/local only.

## Gemini

- [ ] Set `GEMINI_API_KEY` in the repository-root `.env`.
- [ ] Restart the backend.
- [ ] Verify `/api/ai/explain` and AI Command Center.

## Supabase

- [ ] Create or select a Supabase project.
- [ ] Apply migrations or `supabase/AURA_COMPLETE_SETUP.sql`.
- [ ] Set server `SUPABASE_URL` and signing configuration.
- [ ] Set frontend URL/anon key only if hosted sign-in is wanted.
- [ ] Verify login and cross-user RLS.

The current runtime storage is still local JSON/Parquet. It does not use hosted Supabase tables.

## MT5

- [ ] Install MetaTrader 5 and sign in to the terminal.
- [ ] Install the official Python package on a supported Windows/Python combination.
- [ ] Set `MT5_TERMINAL_PATH` if needed.
- [ ] Start the terminal and verify `/api/mt5/status`.

Do not enable real order execution: no broker order-placement adapter exists.
