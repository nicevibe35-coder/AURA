"""Future broker boundary. Nothing here connects to a broker.

A real adapter must be added later, after separate testing, a security review
and a broker eligibility check. Until then every call raises an error.
"""
from abc import ABC, abstractmethod


class LiveTradingDisabledError(RuntimeError):
    """Raised on any attempt to use broker execution in this version."""


class BrokerAdapter(ABC):
    @abstractmethod
    def get_account(self) -> dict: ...

    @abstractmethod
    def place_order(self, order: dict) -> dict: ...

    @abstractmethod
    def get_positions(self) -> list[dict]: ...


class DisabledBroker(BrokerAdapter):
    def _blocked(self):
        raise LiveTradingDisabledError("Live execution is disabled. AURA is research and paper trading only.")

    def get_account(self) -> dict:
        self._blocked()

    def place_order(self, order: dict) -> dict:
        self._blocked()

    def get_positions(self) -> list[dict]:
        self._blocked()
