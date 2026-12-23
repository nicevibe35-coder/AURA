"""Market data provider interface and adapters.

Providers are optional. The app works with CSV uploads alone. A provider that needs an API key
reads it from an environment variable and reports "not configured" when it is missing.

Providers do NOT all support every instrument or timeframe. Check `supports()` and the provider's own documentation.
Only use providers whose terms permit this use. Never scrape websites.
"""
import os
from abc import ABC, abstractmethod
from typing import Callable

import pandas as pd

from engine.data.timeframes import CANDLE_COLUMNS
from engine.errors import ProviderError, ProviderNotConfigured

HttpGet = Callable[[str, dict], dict]


class MarketDataProvider(ABC):
    name: str
    requires_credentials: bool = False
    supported_timeframes: tuple[str, ...] = ()

    @abstractmethod
    def is_configured(self) -> bool: ...

    @abstractmethod
    def fetch(self, symbol: str, timeframe: str, start: pd.Timestamp, end: pd.Timestamp) -> pd.DataFrame:
        """Return candles (open-time, UTC) with the standard columns. Raise ProviderError on failure."""

    def supports(self, timeframe: str) -> bool:
        return timeframe in self.supported_timeframes


def _default_http_get(url: str, params: dict) -> dict:
    import httpx

    try:
        response = httpx.get(url, params=params, timeout=20)
        response.raise_for_status()
        return response.json()
    except httpx.HTTPError as exc:
        raise ProviderError(f"Network request failed: {type(exc).__name__}") from None   # never echo URLs: they contain the key
    except ValueError:
        raise ProviderError("Provider returned a response that is not valid JSON.") from None


class TwelveDataProvider(MarketDataProvider):
    """Twelve Data REST API (https://twelvedata.com/docs). Has a free tier that needs a free API key.

    Written from the public documentation. NOT tested against the live service in this project's
    automated tests (no key and no outbound access in the build environment), only against a hand-written
    sample of the documented response shape. Free-tier coverage and limits change: verify them yourself.
    Set TWELVE_DATA_API_KEY in your environment to enable it.
    """

    name = "twelvedata"
    requires_credentials = True
    supported_timeframes = ("1M", "5M", "15M", "30M", "1H", "4H", "1D")
    _intervals = {"1M": "1min", "5M": "5min", "15M": "15min", "30M": "30min", "1H": "1h", "4H": "4h", "1D": "1day"}
    base_url = "https://api.twelvedata.com/time_series"

    def __init__(self, http_get: HttpGet | None = None):
        self._http_get = http_get or _default_http_get

    def is_configured(self) -> bool:
        return bool(os.environ.get("TWELVE_DATA_API_KEY"))

    @staticmethod
    def _provider_symbol(symbol: str) -> str:
        symbol = symbol.upper()
        if len(symbol) == 6 and symbol.isalpha():
            return f"{symbol[:3]}/{symbol[3:]}"     # XAUUSD -> XAU/USD
        return symbol

    def fetch(self, symbol: str, timeframe: str, start: pd.Timestamp, end: pd.Timestamp) -> pd.DataFrame:
        key = os.environ.get("TWELVE_DATA_API_KEY")
        if not key:
            raise ProviderNotConfigured("Twelve Data is not configured. Set the TWELVE_DATA_API_KEY environment variable.")
        if not self.supports(timeframe):
            raise ProviderError(f"Twelve Data adapter does not support timeframe {timeframe}.")
        params = {
            "symbol": self._provider_symbol(symbol), "interval": self._intervals[timeframe], "timezone": "UTC", "order": "ASC", "format": "JSON",
            "start_date": start.strftime("%Y-%m-%d %H:%M:%S"), "end_date": end.strftime("%Y-%m-%d %H:%M:%S"), "outputsize": 5000, "apikey": key,
        }
        return self.parse_response(self._http_get(self.base_url, params))

    @staticmethod
    def parse_response(payload: dict) -> pd.DataFrame:
        if payload.get("status") == "error" or "values" not in payload:
            raise ProviderError(f"Twelve Data error: {payload.get('message', 'unexpected response')}")
        rows = payload["values"]
        if not rows:
            raise ProviderError("Twelve Data returned no candles for this request.")
        frame = pd.DataFrame(rows)
        needed = {"datetime", "open", "high", "low", "close"}
        if not needed.issubset(frame.columns):
            raise ProviderError("Twelve Data response is missing expected fields.")
        out = pd.DataFrame({"timestamp": pd.to_datetime(frame["datetime"], utc=True, errors="coerce")})
        for col in ("open", "high", "low", "close"):
            out[col] = pd.to_numeric(frame[col], errors="coerce")
        out["volume"] = pd.to_numeric(frame["volume"], errors="coerce").fillna(0.0) if "volume" in frame else 0.0
        if out[["timestamp", "open", "high", "low", "close"]].isna().any().any():
            raise ProviderError("Twelve Data returned rows that could not be read. Nothing was stored.")
        return out[CANDLE_COLUMNS].sort_values("timestamp").reset_index(drop=True)


PROVIDERS: dict[str, Callable[[], MarketDataProvider]] = {"twelvedata": TwelveDataProvider}
