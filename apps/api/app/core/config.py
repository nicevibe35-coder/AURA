"""Application settings, read from environment variables (.env file in development)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "AURA API"
    environment: str = "development"
    # Browser origins allowed to call this API.
    cors_origins: list[str] = ["http://localhost:3000"]
    # Supabase values stay on the server only. Never put these in the frontend.
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    # Safety switch. Real order execution does not exist in this version.
    live_trading_enabled: bool = False
    # Authentication. "jwt" verifies Supabase access tokens. "demo" gives every caller one fixed demo user
    # and is refused when ENVIRONMENT=production.
    auth_mode: str = "demo"
    supabase_jwt_secret: str = ""            # for HS256 projects (Supabase Dashboard > Project Settings > API > JWT secret)
    supabase_jwt_audience: str = "authenticated"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_seconds: float = 30
    mt5_terminal_path: str = ""
    # Where uploaded candles (Parquet) and per-user JSON records are kept. Never inside Supabase.
    data_dir: str = "data"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
