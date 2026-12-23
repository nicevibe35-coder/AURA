"""One call from candles + strategy to a full, honest backtest result."""
from dataclasses import dataclass, field

import pandas as pd

from engine.backtest.config import BacktestConfig
from engine.backtest.metrics import calculate_metrics
from engine.backtest.simulator import SkippedSignal, Trade, simulate
from engine.errors import AuraError
from engine.markets import get_market
from engine.strategies.base import Strategy, prepare_data

LIMITATIONS = [
    "Candles are treated as mid prices; spread, slippage and commission are ASSUMED values, not your broker's.",
    "Inside one candle the order of events is unknown. If stop and target are both reachable in the same candle, the stop is assumed to hit first.",
    "Drawdown is measured on closed-trade balance, so swings inside open trades are not included.",
    "Fills are idealised: no partial fills, requotes, rejected orders, swap/rollover or news-time spread widening.",
    "A target that is gapped past still fills at the target price (no price improvement is assumed).",
    "A backtest describes the past on one data set. It does not predict future results and is not evidence of an edge until tested out-of-sample.",
]


@dataclass
class BacktestResult:
    symbol: str
    exec_timeframe: str
    strategy: str
    data_start: str
    data_end: str
    candle_count: int
    config: dict
    costs: dict
    trades: list[Trade]
    skipped: list[SkippedSignal]
    equity_curve: list[dict]
    metrics: dict
    strategy_counts: dict = field(default_factory=dict)
    strategy_config: dict = field(default_factory=dict)
    limitations: list[str] = field(default_factory=lambda: list(LIMITATIONS))

    def to_dict(self) -> dict:
        return {
            "symbol": self.symbol, "exec_timeframe": self.exec_timeframe, "strategy": self.strategy,
            "data_start": self.data_start, "data_end": self.data_end, "candle_count": self.candle_count,
            "config": self.config, "costs": self.costs, "metrics": self.metrics,
            "trades": [t.to_dict() for t in self.trades], "skipped": [s.to_dict() for s in self.skipped],
            "equity_curve": self.equity_curve, "strategy_counts": self.strategy_counts,
            "strategy_config": self.strategy_config, "limitations": self.limitations,
        }


def run_backtest(candles: pd.DataFrame, exec_timeframe: str, strategy: Strategy, symbol: str, config: BacktestConfig | None = None) -> BacktestResult:
    config = config or BacktestConfig()
    config.validate()
    market = get_market(symbol)
    if len(candles) < 50:
        raise AuraError("At least 50 candles are needed to run a backtest.")
    data = prepare_data(candles, exec_timeframe, strategy.required_higher_timeframes())
    result = strategy.generate_signals(data)
    trades, skipped, curve = simulate(data.exec, exec_timeframe, result.signals, market, config)
    return BacktestResult(
        symbol=market.symbol, exec_timeframe=exec_timeframe, strategy=strategy.name,
        data_start=data.exec["timestamp"].iloc[0].isoformat(), data_end=data.exec["timestamp"].iloc[-1].isoformat(),
        candle_count=len(data.exec), config=config.to_dict(), costs=config.resolved_costs(market),
        trades=trades, skipped=skipped, equity_curve=curve,
        metrics=calculate_metrics(trades, skipped, curve, config.initial_balance),
        strategy_counts=result.counts, strategy_config=result.config,
    )
