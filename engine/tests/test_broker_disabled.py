import pytest

from engine.broker.interface import DisabledBroker, LiveTradingDisabledError


@pytest.mark.parametrize("call", [
    lambda b: b.get_account(),
    lambda b: b.place_order({"symbol": "XAUUSD"}),
    lambda b: b.get_positions(),
])
def test_every_broker_call_is_blocked(call):
    with pytest.raises(LiveTradingDisabledError):
        call(DisabledBroker())
