"""Request bodies. Responses are plain JSON built from stored records."""
from typing import Literal

from pydantic import BaseModel, Field

Symbol = Field(pattern=r"^[A-Za-z0-9]{3,12}$")
Timeframe = Literal["1M", "5M", "15M", "30M", "1H", "4H", "1D"]


class StrategyIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=500)
    market: str = Symbol
    status: Literal["draft", "active", "archived"] = "draft"
    config: dict = Field(default_factory=dict)       # validated by engine StructureConfig.from_dict


class StrategyPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=500)
    status: Literal["draft", "active", "archived"] | None = None
    config: dict | None = None


class BacktestSettings(BaseModel):
    initial_balance: float = Field(default=10_000, gt=0, le=1e9)
    risk_pct: float = Field(default=1.0, gt=0, le=10)
    max_trades_per_day: int = Field(default=2, ge=1, le=50)
    max_hold_hours: float = Field(default=8.0, gt=0, le=720)
    spread: float | None = Field(default=None, ge=0)
    slippage: float | None = Field(default=None, ge=0)
    commission_per_lot: float | None = Field(default=None, ge=0)


class DatasetRef(BaseModel):
    symbol: str = Symbol
    timeframe: Timeframe
    source: str = Field(default="csv", pattern=r"^[A-Za-z0-9_-]{1,32}$")


class BacktestIn(BaseModel):
    strategy_id: str = Field(min_length=1, max_length=64)
    dataset: DatasetRef
    start: str | None = None          # ISO date/time, UTC
    end: str | None = None
    settings: BacktestSettings = Field(default_factory=BacktestSettings)


class PaperAccountIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    strategy_id: str = Field(min_length=1, max_length=64)
    dataset: DatasetRef
    settings: BacktestSettings = Field(default_factory=BacktestSettings)
    start_after: str | None = None    # ISO time. Signals confirmed on or before this are ignored. Default: replay from the first candle.


class WatchlistIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    symbols: list[str] = Field(default_factory=list, max_length=100)


class OptimiseIn(BaseModel):
    strategy_id: str = Field(min_length=1, max_length=64)
    dataset: DatasetRef
    start: str | None = None
    end: str | None = None
    settings: BacktestSettings = Field(default_factory=BacktestSettings)
    grid: dict[str, list[float | int | bool]] = Field(min_length=1, max_length=6)
    objective: Literal["profit_factor", "net_pnl", "expectancy_r"] = "profit_factor"
    train_fraction: float = Field(default=0.7, ge=0.3, le=0.9)
    min_trades: int = Field(default=10, ge=1, le=1000)
