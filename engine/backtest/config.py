"""Backtest settings. Cost defaults come from engine/markets.py and are ASSUMPTIONS, not broker quotes."""
from dataclasses import asdict, dataclass

from engine.errors import ConfigError
from engine.markets import MarketSpec


@dataclass
class BacktestConfig:
    initial_balance: float = 10_000.0
    risk_pct: float = 1.0                   # percent of current balance risked per trade
    max_trades_per_day: int = 2             # counted by ENTRY date, UTC
    max_hold_hours: float = 8.0
    min_lot: float = 0.01
    lot_step: float = 0.01
    max_lots: float = 50.0
    spread: float | None = None             # full spread in price units; None = market default
    slippage: float | None = None           # per market fill (entry, stop, time exit); None = market default
    commission_per_lot: float | None = None  # round-turn USD per lot; None = market default

    def validate(self) -> None:
        if self.initial_balance <= 0:
            raise ConfigError("initial_balance must be greater than 0")
        if not 0 < self.risk_pct <= 10:
            raise ConfigError("risk_pct must be greater than 0 and at most 10")
        if self.max_trades_per_day < 1:
            raise ConfigError("max_trades_per_day must be at least 1")
        if self.max_hold_hours <= 0:
            raise ConfigError("max_hold_hours must be greater than 0")
        if self.min_lot <= 0 or self.lot_step <= 0 or self.max_lots < self.min_lot:
            raise ConfigError("lot settings must be positive and max_lots >= min_lot")
        for name in ("spread", "slippage", "commission_per_lot"):
            value = getattr(self, name)
            if value is not None and value < 0:
                raise ConfigError(f"{name} cannot be negative")

    def resolved_costs(self, market: MarketSpec) -> dict:
        return {
            "spread": market.default_spread if self.spread is None else self.spread,
            "slippage": market.default_slippage if self.slippage is None else self.slippage,
            "commission_per_lot": market.default_commission_per_lot if self.commission_per_lot is None else self.commission_per_lot,
        }

    def to_dict(self) -> dict:
        return asdict(self)
