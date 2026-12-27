# MetaTrader 5 setup

MT5 is used only for read-only market data. AURA never places an MT5 order.

## Requirements

- Windows with MetaTrader 5 installed.
- An MT5 broker terminal that is signed in and permitted to use local terminal APIs.
- Python 3.10 or a newer supported version with the official `MetaTrader5` package.
- The terminal running while AURA requests status, symbols, quotes or candles.

Set `MT5_TERMINAL_PATH` in the backend `.env` only if the terminal is not on the normal path. Leave it blank for terminal auto-discovery.

## Install and run

From the repository root:

```powershell
.\.venv\Scripts\python.exe -m pip install MetaTrader5
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir apps/api --reload
```

Open `http://localhost:8000/api/mt5/status`.

## Verification

- `verification: verified_terminal` means initialization succeeded.
- `verification: terminal_not_available` means the package loaded but terminal initialization failed.
- `verification: mock_or_unavailable` means the package or terminal could not be verified.
- `package_available: false` means the Python package is not installed.
- `live_orders: false` is always returned and order placement is not implemented.

The status response may include a broker, server and account login when safely returned by the terminal. Passwords and API secrets are never requested or returned.
