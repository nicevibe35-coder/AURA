# Deployment

## Local production-style run

1. Install backend and frontend dependencies.
2. Copy `.env.example` to `.env` and configure the backend.
3. Run the API with the repository root on `PYTHONPATH`.
4. Configure `apps/web/.env.local`.
5. Run frontend lint, type checking, tests and `npm run build`.

## Production gates

- Set `ENVIRONMENT=production`.
- Set `AUTH_MODE=jwt`.
- Configure an explicit CORS origin allowlist.
- Set server-side Gemini and Supabase credentials.
- Keep `LIVE_TRADING_ENABLED=false`.
- Do not deploy with demo/shared local storage for a hosted multi-user service.
- Deploy HTTPS and configure secrets through the hosting platform.
- Add persistent Supabase repositories before relying on account data across restarts.
- If MT5 is used on the API host, install the terminal and official Python package on Windows.

## Verification

Run Python tests and frontend tests/build. Confirm `/health` reports API status and Gemini configuration status.
Credentials are still not live-connected until a real authenticated request succeeds.
