"""Optional, read-only adapter for the official MetaTrader5 Python package.

This module never exposes account credentials or exposes order-placement methods.
It deliberately distinguishes a package/terminal absence from verified MT5 connectivity.
"""
from __future__ import annotations

import importlib
from datetime import datetime, timezone
from typing import Any

import pandas as pd

from engine.data.timeframes import CANDLE_COLUMNS, TIMEFRAME_MINUTES, timeframe_delta


class MT5ReadOnlyAdapter:
    def __init__(self, terminal_path: str = ""):
        self.terminal_path = terminal_path
        self._module = None
        try:
            self._module = importlib.import_module("MetaTrader5")
        except (ImportError, ModuleNotFoundError):
            pass
        self.initialized = False

    @property
    def package_available(self) -> bool:
        return self._module is not None

    def status(self) -> dict[str, Any]:
        if not self.package_available:
            return {
                "connected": False,
                "package_available": False,
                "terminal_available": False,
                "verification": "mock_or_unavailable",
                "message": "The official MetaTrader5 Python package is not installed.",
                "live_orders": False,
            }

        try:
            kwargs = {"path": self.terminal_path} if self.terminal_path else {}
            self.initialized = bool(self._module.initialize(**kwargs))
        except Exception:
            self.initialized = False

        if not self.initialized:
            error = None
            try:
                error = self._module.last_error()
            except Exception:
                pass
            return {
                "connected": False,
                "package_available": True,
                "terminal_available": False,
                "verification": "terminal_not_available",
                "message": "MT5 terminal initialization failed. Verify that the terminal is installed, running, and accessible.",
                "terminal_error": list(error) if isinstance(error, tuple) else error,
                "live_orders": False,
            }

        terminal = self._module.terminal_info()
        account = self._module.account_info()
        terminal_dict = terminal._asdict() if hasattr(terminal, "_asdict") else dict(terminal) if hasattr(terminal, "items") else {}
        account_dict = account._asdict() if hasattr(account, "_asdict") else dict(account) if hasattr(account, "items") else {}
        safe_account = {
            key: account_dict[key]
            for key in ("login", "trade_mode", "server", "company", "currency", "name")
            if key in account_dict
        }
        terminal_flags = {
            key: terminal_dict[key]
            for key in ("connected", "trade_allowed", "tradeapi_disabled", "community_connection")
            if key in terminal_dict
        }
        return {
            "connected": bool(terminal_flags.get("connected", True)),
            "package_available": True,
            "terminal_available": True,
            "verification": "verified_terminal",
            "message": "Verified through the official MetaTrader5 Python package.",
            "terminal": terminal_flags,
            "account": safe_account,
            "live_orders": False,
        }

    def symbols(self) -> dict[str, Any]:
        status = self.status()
        if not status["connected"]:
            return status | {"symbols": []}
        try:
            items = self._module.symbols_get()
            if items is None:
                return status | {"symbols": [], "warning": "The terminal returned no symbols."}
            names = sorted({str(item.name) for item in items if getattr(item, "name", "")})
            preferred = [name for name in names if name.upper() in ("XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "NZDUSD", "USDCHF")]
            return status | {"symbols": preferred + [name for name in names if name not in preferred]}
        except Exception as exc:
            return status | {"symbols": [], "error": f"Symbol discovery failed: {type(exc).__name__}"}

    def quote(self, symbol: str) -> dict[str, Any]:
        status = self.status()
        if not status["connected"]:
            return status | {"symbol": symbol, "quote": None}
        try:
            tick = self._module.symbol_info_tick(symbol)
            if tick is None:
                return status | {"symbol": symbol, "quote": None, "error": "The symbol has no current quote."}
            tick_dict = tick._asdict() if hasattr(tick, "_asdict") else dict(tick)
            time_value = tick_dict.get("time")
            timestamp = datetime.fromtimestamp(time_value, tz=timezone.utc).isoformat() if time_value else None
            return status | {
                "symbol": symbol,
                "quote": {
                    "bid": tick_dict.get("bid"),
                    "ask": tick_dict.get("ask"),
                    "last": tick_dict.get("last"),
                    "time": timestamp,
                },
                "freshness": "verified_terminal_quote",
            }
        except Exception as exc:
            return status | {"symbol": symbol, "quote": None, "error": f"Quote retrieval failed: {type(exc).__name__}"}

    def candles(self, symbol: str, timeframe: str, start: datetime, end: datetime) -> dict[str, Any]:
        status = self.status()
        if not status["connected"]:
            return status | {"symbol": symbol, "timeframe": timeframe, "candles": [], "coverage": None}
        if timeframe not in TIMEFRAME_MINUTES:
            return status | {"symbol": symbol, "timeframe": timeframe, "candles": [], "error": "Unsupported timeframe."}
        mt5_timeframes = {
            "1M": "TIMEFRAME_M1", "5M": "TIMEFRAME_M5", "15M": "TIMEFRAME_M15",
            "30M": "TIMEFRAME_M30", "1H": "TIMEFRAME_H1", "4H": "TIMEFRAME_H4", "1D": "TIMEFRAME_D1",
        }
        try:
            rates = self._module.copy_rates_range(symbol, getattr(self._module, mt5_timeframes[timeframe]), start, end)
            if rates is None or len(rates) == 0:
                return status | {"symbol": symbol, "timeframe": timeframe, "candles": [], "coverage": {"rows": 0}}
            frame = pd.DataFrame(rates)
            out = pd.DataFrame({
                "timestamp": pd.to_datetime(frame["time"], unit="s", utc=True),
                "open": pd.to_numeric(frame["open"], errors="coerce"),
                "high": pd.to_numeric(frame["high"], errors="coerce"),
                "low": pd.to_numeric(frame["low"], errors="coerce"),
                "close": pd.to_numeric(frame["close"], errors="coerce"),
                "volume": pd.to_numeric(frame["tick_volume"], errors="coerce").fillna(0.0),
            })
            out = out.drop_duplicates("timestamp").sort_values("timestamp").reset_index(drop=True)
            out = out.dropna(subset=["timestamp", "open", "high", "low", "close"])
            if out.empty:
                return status | {"symbol": symbol, "timeframe": timeframe, "candles": [], "coverage": {"rows": 0}, "error": "MT5 returned no valid OHLC rows."}
            timestamps = out["timestamp"]
            delta = timeframe_delta(timeframe)
            diffs = timestamps.diff()
            missing_bars = int(max(0, sum(int(v / delta) - 1 for v in diffs[diffs > delta])))
            coverage = {
                "rows": len(out),
                "start": timestamps.iloc[0].isoformat(),
                "end": timestamps.iloc[-1].isoformat(),
                "missing_bars": missing_bars,
            }
            out["timestamp"] = out["timestamp"].map(lambda value: value.isoformat())
            return status | {"symbol": symbol, "timeframe": timeframe, "candles": out[CANDLE_COLUMNS].to_dict(orient="records"), "coverage": coverage}
        except Exception as exc:
            return status | {"symbol": symbol, "timeframe": timeframe, "candles": [], "coverage": None, "error": f"Candle retrieval failed: {type(exc).__name__}"}
