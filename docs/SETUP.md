# Setup (Windows 10/11, PowerShell)

Everything below runs on your own computer. **You do not need Supabase, a broker or any paid service** to use the
backtester, optimiser and replay paper trading in demo mode.

## 0. One-time installs
- Python 3.12 or newer: https://www.python.org/downloads/ (tick "Add python.exe to PATH")
- Node.js 20 LTS or newer: https://nodejs.org/
- Git: https://git-scm.com/download/win

Check in PowerShell:
```powershell
python --version
node --version
git --version
```
If PowerShell refuses to run the activation script, run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

## 1. Backend (API + engine)
Open PowerShell in the project folder (the one containing `apps`, `engine`, `docs`):
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r apps\api\requirements.txt
pip install pytest
Copy-Item .env.example .env
$env:PYTHONPATH = (Get-Location).Path
uvicorn app.main:app --app-dir apps/api --reload --port 8000
```
Leave this window open. Check http://localhost:8000/health in your browser. It should show `"status":"ok"` and `"live_trading_enabled":false`.
Every new PowerShell window needs `.\.venv\Scripts\Activate.ps1` and the `$env:PYTHONPATH` line again.

## 2. Frontend
Open a **second** PowerShell window:
```powershell
cd apps\web
npm install
Copy-Item ..\..\.env.example .env.local   # then delete the backend lines if you like; blank Supabase values = demo mode
npm run dev
```
Open http://localhost:3000. For a production-style run: `npm run build` then `npm run start`.
If you start the frontend on another port, add that origin to `CORS_ORIGINS` in `.env` and restart the API.

## 3. Optional: turn on real sign-in (Supabase)
1. Create a free project at https://supabase.com. In the SQL editor run `supabase/migrations/0001...0009` in order (see DATABASE.md; the current API does not read these tables yet, but sign-up creates the profile row).
2. Backend `.env`: `AUTH_MODE=jwt`, plus either `SUPABASE_JWT_SECRET` (HS256 projects) or `SUPABASE_URL` (projects with asymmetric signing keys).
3. Frontend `apps/web/.env.local`: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the anon key only, never the service-role key).
4. Restart both servers. You will be sent to `/login`.
This path is implemented and unit-tested with locally generated tokens, but **has not been run against a real Supabase project**. Expect to debug it.

## 4. Optional: market data
Download candles from your own source (for example a MetaTrader or broker CSV export) with columns for time, open, high, low, close (volume optional). Use **Data Sources → Upload candle CSV**. Tell AURA the file's timezone. It stores UTC.
Twelve Data (`TWELVE_DATA_API_KEY`) has an adapter in `engine/data/providers.py`, written from their documentation and **not tested live**; no screen uses it yet.

## 5. Browser walk-through
1. **Data Sources:** choose XAUUSD, pick your CSV, press *Validate and store*. Read the rejected/duplicate/gap counts. A bad file should give a plain error and store nothing.
2. **Backtesting:** *New engine strategy → Save strategy*, then *Run backtest*. Check the trades table, the "Signals not traded" reasons and the limitations list. Change spread/slippage and run again: net P&L should fall as costs rise.
3. **Optimisation:** run the default grid. Read the warnings. The *Test* columns are data the ranking never saw.
4. **Paper Trading:** create a replay account, press *Advance*, open *Details*. Pressing *Advance* again with no new candles adds nothing.
5. Toggle **Sample preview** on any of these pages to see the original mock screens, labelled SAMPLE.
6. Stop the API window and reload: the engine screens should explain that the API is not running instead of breaking.
