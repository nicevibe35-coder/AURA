"""Shared logic that loads candles, builds a strategy from a stored record and runs the engine."""
import pandas as pd
from fastapi import HTTPException

from app.repositories.json_store import UserSpace
from app.schemas.api import BacktestSettings, DatasetRef
from engine.backtest import BacktestConfig
from engine.errors import AuraError
from engine.strategies import StructureConfig, StructureStrategy

MAX_CANDLES = 600_000      # keeps one synchronous request to a sensible size


def not_found(what: str) -> HTTPException:
    return HTTPException(404, {"error": "not_found", "message": f"{what} was not found."})


def bad_request(message: str, **extra) -> HTTPException:
    return HTTPException(422, {"error": "invalid_request", "message": message, **extra})


def parse_time(value: str | None, label: str) -> pd.Timestamp | None:
    if not value:
        return None
    try:
        ts = pd.Timestamp(value)
    except Exception:
        raise bad_request(f"{label} is not a valid date/time.") from None
    return ts.tz_localize("UTC") if ts.tzinfo is None else ts.tz_convert("UTC")


def load_candles(space: UserSpace, ref: DatasetRef, start=None, end=None) -> pd.DataFrame:
    try:
        candles = space.candles.load(ref.symbol, ref.timeframe, ref.source, start, end)
    except AuraError as exc:
        raise not_found("That dataset") from exc
    if candles.empty:
        raise bad_request("The selected date range contains no candles.")
    if len(candles) > MAX_CANDLES:
        raise bad_request(f"{len(candles):,} candles selected; the limit per run is {MAX_CANDLES:,}. Choose a shorter date range.")
    return candles


def build_strategy(record: dict, exec_timeframe: str) -> StructureStrategy:
    try:
        config = StructureConfig.from_dict(record["config"])
    except AuraError as exc:
        raise bad_request(f"Strategy settings are invalid: {exc}") from exc
    if config.exec_timeframe != exec_timeframe:
        raise bad_request(f"This strategy executes on {config.exec_timeframe} candles but the dataset is {exec_timeframe}.")
    return StructureStrategy(config)


def engine_config(settings: BacktestSettings) -> BacktestConfig:
    return BacktestConfig(**settings.model_dump())
