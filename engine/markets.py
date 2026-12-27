"""Market-specific settings used by the data loader and the backtester.

IMPORTANT: spread, slippage and commission values are ASSUMPTIONS for modelling.
They are not live quotes and will differ from any real broker. Replace them with
your own broker's figures before trusting cost-sensitive results.

Only instruments quoted in USD are supported, so profit and loss can be computed directly in USD:
    profit (USD) = price difference x contract_size x lots
"""
from dataclasses import dataclass

from engine.errors import AuraError


@dataclass(frozen=True)
class MarketSpec:
    symbol: str
    name: str
    market_class: str              # "Metals", "Forex", "Indices" or "Crypto"
    price_decimals: int
    contract_size: float           # units of the instrument in 1.0 lot
    default_spread: float          # assumed full spread, in price units
    default_slippage: float        # assumed slippage per fill, in price units
    default_commission_per_lot: float   # assumed round-turn commission in USD per lot
    closes_on_weekends: bool       # False for crypto, which trades 24/7


MARKETS: dict[str, MarketSpec] = {
    m.symbol: m
    for m in [
        MarketSpec("XAUUSD", "Gold / US Dollar", "Metals", 2, 100, 0.30, 0.05, 7.0, True),
        MarketSpec("XAGUSD", "Silver / US Dollar", "Metals", 3, 5000, 0.030, 0.005, 7.0, True),
        MarketSpec("EURUSD", "Euro / US Dollar", "Forex", 5, 100_000, 0.00012, 0.00002, 7.0, True),
        MarketSpec("GBPUSD", "Pound / US Dollar", "Forex", 5, 100_000, 0.00015, 0.00002, 7.0, True),
        MarketSpec("AUDUSD", "Aussie / US Dollar", "Forex", 5, 100_000, 0.00015, 0.00002, 7.0, True),
        MarketSpec("NAS100", "Nasdaq 100", "Indices", 1, 1, 1.5, 0.5, 0.0, True),
        MarketSpec("US30", "Dow Jones 30", "Indices", 1, 1, 3.0, 1.0, 0.0, True),
        MarketSpec("SPX500", "S&P 500", "Indices", 1, 1, 0.5, 0.2, 0.0, True),
        MarketSpec("BTCUSD", "Bitcoin / US Dollar", "Crypto", 1, 1, 30.0, 10.0, 0.0, False),
        MarketSpec("ETHUSD", "Ether / US Dollar", "Crypto", 2, 1, 2.0, 0.5, 0.0, False),
        MarketSpec("SOLUSD", "Solana / US Dollar", "Crypto", 3, 1, 0.05, 0.01, 0.0, False),
    ]
}


def get_market(symbol: str) -> MarketSpec:
    try:
        return MARKETS[symbol.upper()]
    except KeyError:
        raise AuraError(f"Unsupported market '{symbol}'. Supported: {', '.join(MARKETS)}") from None
