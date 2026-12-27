from fastapi import APIRouter

from app.core.config import get_settings
from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    settings = get_settings()
    return HealthResponse(
        status="ok",
        app=settings.app_name,
        environment=settings.environment,
        live_trading_enabled=settings.live_trading_enabled,
        gemini_configured=bool(settings.gemini_api_key),
        gemini_model=settings.gemini_model,
    )
