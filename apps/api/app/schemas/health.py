from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    app: str
    environment: str
    live_trading_enabled: bool
    gemini_configured: bool
    gemini_model: str
