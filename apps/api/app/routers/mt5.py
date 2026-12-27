from datetime import datetime

from fastapi import APIRouter, Depends, Query

from app.core.config import Settings, get_settings
from app.services.runs import bad_request
from engine.broker.mt5 import MT5ReadOnlyAdapter

router = APIRouter(prefix="/api/mt5", tags=["MT5 read-only market data"])


def _adapter(settings: Settings) -> MT5ReadOnlyAdapter:
    return MT5ReadOnlyAdapter(settings.mt5_terminal_path)


@router.get("/status")
def mt5_status(settings: Settings = Depends(get_settings)):
    return _adapter(settings).status()


@router.get("/symbols")
def mt5_symbols(settings: Settings = Depends(get_settings)):
    return _adapter(settings).symbols()


@router.get("/quote")
def mt5_quote(symbol: str = Query(pattern=r"^[A-Za-z0-9_.-]{3,24}$"), settings: Settings = Depends(get_settings)):
    return _adapter(settings).quote(symbol.upper())


@router.get("/candles")
def mt5_candles(
    symbol: str = Query(pattern=r"^[A-Za-z0-9_.-]{3,24}$"),
    timeframe: str = "1H",
    start: datetime = Query(...),
    end: datetime = Query(...),
    settings: Settings = Depends(get_settings),
):
    if start.tzinfo is None or end.tzinfo is None:
        raise bad_request("start and end must include timezone offsets.")
    if start >= end:
        raise bad_request("start must be before end.")
    return _adapter(settings).candles(symbol.upper(), timeframe, start, end)
