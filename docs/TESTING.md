# Testing

## Run everything
```powershell
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH = (Get-Location).Path
python -m pytest -q                 # engine + API (+ database tests if AURA_TEST_PG_URL is set)
cd apps\web
npm run lint ; npx tsc --noEmit ; npm run test ; npm run build
```
Browser checks (need both servers running on a production build; `npm i -D playwright` then `npx playwright install chromium`):
```powershell
cd apps\web
npm run build ; npm run start -- -p 3100      # window 3
node e2e\ui-sample.e2e.js                       # 56 checks, sample screens
node e2e\overflow.e2e.js                        # no sideways scrolling at phone width
node e2e\engine.e2e.js <path-to-a-candle.csv> <folder-for-screenshot>   # real-engine screens; start the API with CORS_ORIGINS=["http://localhost:3100"]
```

## Results from the last full run (this build, in a Linux container, not on Windows)
| Check | Result |
|---|---|
| `pytest` with a local PostgreSQL 16 | **180 passed** |
| `pytest` without a database | 145 passed, **35 skipped** (skipped, not passed) |
| Vitest component/unit tests | 15 passed |
| TypeScript, ESLint, production build | 0 errors, 0 warnings, build succeeds |
| Browser, sample screens | 56/56 |
| Browser, real engine against live API | 17/17 |
| `npm audit --omit=dev`, `pip-audit` | no known vulnerabilities |

## What the important tests prove
- **No look-ahead:** cutting off or rewriting the *future* candles never changes earlier signals or trades (strategy and full backtest), and changing only the test period never changes optimiser ranking.
- **Backtest maths:** sizing, costs, stop/target triggers on the bid/ask side, gaps, max-hold exit, daily limit, one-position rule, drawdown and profit factor are checked against hand-calculated numbers.
- **Isolation:** user A cannot read, change or delete user B's data (API tests) and RLS blocks cross-user access in PostgreSQL (35 tests; a deliberately weakened policy made 5 fail).
- **Auth:** expired, wrong-key, wrong-audience, missing-subject, `alg: none` and unexpected-algorithm tokens are rejected.

## Not tested
Windows itself (commands are standard but unrun), a hosted Supabase project (login and JWKS), the Twelve Data live API,
large real-world CSV files (a synthetic 200,000-candle backtest took about 1 second, measured once, not a benchmark), accessibility beyond basic labels, and anything involving real brokers (none exists).
