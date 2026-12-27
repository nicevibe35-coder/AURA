"""FastAPI entry point. Run with: uvicorn app.main:app --reload"""
import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.logging import setup_logging
from app.routers import ai, backtests, data, health, mt5, optimisations, paper, strategies, trades, watchlists
from engine.errors import AuraError

setup_logging()
logger = logging.getLogger("aura.api")


def create_app() -> FastAPI:
    settings = get_settings()
    if settings.auth_mode == "demo" and settings.environment.lower() == "production":
        raise RuntimeError("AUTH_MODE=demo is not allowed when ENVIRONMENT=production.")
    app = FastAPI(title=settings.app_name, version="0.1.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        body = exc.detail if isinstance(exc.detail, dict) else {"error": "http_error", "message": str(exc.detail)}
        return JSONResponse(status_code=exc.status_code, content=body, headers=getattr(exc, "headers", None))

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Field names and messages only. The submitted values are not echoed back.
        issues = [{"field": ".".join(str(p) for p in e["loc"] if p != "body"), "message": e["msg"]} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"error": "validation_error", "message": "Some fields are invalid.", "issues": issues})

    @app.exception_handler(AuraError)
    async def engine_error(request: Request, exc: AuraError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"error": "invalid_request", "message": str(exc)})

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        # Log the detail on the server, return a safe message to the client.
        logger.exception("Unhandled error on %s", request.url.path)
        return JSONResponse(status_code=500, content={"error": "internal_error", "message": "Something went wrong."})

    app.include_router(health.router)
    for module in (data, strategies, backtests, optimisations, trades, paper, watchlists, ai, mt5):
        app.include_router(module.router)
    return app


app = create_app()
