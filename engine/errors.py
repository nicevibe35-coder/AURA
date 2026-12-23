"""Error types shared across the engine. Each one carries a message that is safe to show to a user."""


class AuraError(Exception):
    """Base class for expected, user-explainable errors."""


class DataValidationError(AuraError):
    """The supplied market data cannot be used. `issues` lists every problem found."""

    def __init__(self, message: str, issues: list[str] | None = None):
        super().__init__(message)
        self.issues = issues or [message]


class ProviderError(AuraError):
    """A market data provider returned an error or an unusable response."""


class ProviderNotConfigured(ProviderError):
    """A provider needs credentials (set as environment variables) that are missing."""


class ConfigError(AuraError):
    """A strategy or backtest configuration value is invalid."""
