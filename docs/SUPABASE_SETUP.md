# Supabase Setup

## 1. Create the project

1. Create a Supabase account and organization.
2. Create a new project and record the project URL and anonymous key.
3. Keep the database password and service-role key private.

## 2. Apply the database schema

Open the Supabase SQL Editor and run the complete file:

`supabase/AURA_COMPLETE_SETUP.sql`

Alternatively, run every file in `supabase/migrations` in numeric filename order.

The schema creates profiles, preferences, strategies, backtests, paper-trading tables, watchlists,
market metadata and notifications. Every application table has owner enforcement and row-level security.

## 3. Configure authentication

Choose one backend JWT verification mode:

- **HS256:** set `SUPABASE_JWT_SECRET` in the backend `.env`.
- **Asymmetric:** set `SUPABASE_URL` and configure AURA to verify the project's JWKS.

Set `AUTH_MODE=jwt` and `ENVIRONMENT=production` on the hosted API.
Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the frontend.
Do not expose `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, or `GEMINI_API_KEY` to Next.js.

## 4. Verify

1. Create two test accounts.
2. Sign in as account A and create a strategy or watchlist.
3. Verify account B cannot read or change account A's records.
4. Test sign-up, refresh, logout and expired-session behavior.
5. Confirm anonymous requests cannot access protected tables.
6. Confirm the API rejects `AUTH_MODE=demo` with `ENVIRONMENT=production`.

## 5. RLS troubleshooting

- Confirm policies in the SQL migration output.
- Use the SQL test shim and PostgreSQL test suite if a local PostgreSQL instance is available.
- If a legitimate request is blocked, inspect the `user_id`/`id` ownership column; do not disable RLS.
- Use the service role only in a trusted server process and never in browser code.

## 6. Current runtime limitation

The current FastAPI runtime stores data in local JSON/Parquet files and is not yet backed by these Supabase tables.
The schema is complete for manual setup and hosted implementation, but a real Supabase storage repository must
be added before a hosted multi-device deployment is considered persistent.
