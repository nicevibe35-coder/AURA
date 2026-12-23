"""Who is calling? The user id ALWAYS comes from a verified token (or the fixed demo user), never from the request body.

jwt mode: Supabase access tokens are verified here.
  * HS256 tokens: checked with SUPABASE_JWT_SECRET.
  * ES256/RS256 tokens (Supabase asymmetric signing keys): checked with the project's public keys from
    SUPABASE_URL/auth/v1/.well-known/jwks.json. This path is covered by tests with locally generated keys,
    but has NOT been run against a real Supabase project (no credentials available).
demo mode: one fixed demo user. Only allowed outside production.
"""
import re
from dataclasses import dataclass
from functools import lru_cache

import jwt
from fastapi import Depends, Header, HTTPException

from app.core.config import Settings, get_settings

DEMO_USER_ID = "00000000-0000-0000-0000-00000000demo"
USER_ID_PATTERN = re.compile(r"^[A-Za-z0-9-]{8,64}$")
ALLOWED_ALGORITHMS = {"HS256", "ES256", "RS256"}


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: str | None = None
    is_demo: bool = False


def unauthorized(message: str) -> HTTPException:
    return HTTPException(status_code=401, detail={"error": "unauthorized", "message": message}, headers={"WWW-Authenticate": "Bearer"})


@lru_cache
def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)


def resolve_signing_key(token: str, settings: Settings):
    """Overridable in tests. Returns the key used to verify this token."""
    header = jwt.get_unverified_header(token)
    alg = header.get("alg")
    if alg not in ALLOWED_ALGORITHMS:
        raise jwt.InvalidAlgorithmError(f"algorithm {alg} is not accepted")
    if alg == "HS256":
        if not settings.supabase_jwt_secret:
            raise jwt.InvalidKeyError("server has no SUPABASE_JWT_SECRET configured")
        return settings.supabase_jwt_secret, ["HS256"]
    if not settings.supabase_url:
        raise jwt.InvalidKeyError("server has no SUPABASE_URL configured")
    url = settings.supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json"
    return _jwks_client(url).get_signing_key_from_jwt(token).key, [alg]


def verify_token(token: str, settings: Settings, key_resolver=resolve_signing_key) -> CurrentUser:
    try:
        key, algorithms = key_resolver(token, settings)
        claims = jwt.decode(token, key, algorithms=algorithms, audience=settings.supabase_jwt_audience, options={"require": ["exp", "sub"]})
    except jwt.ExpiredSignatureError:
        raise unauthorized("Your session has expired. Please sign in again.") from None
    except jwt.PyJWTError:
        raise unauthorized("Invalid authentication token.") from None
    sub = str(claims.get("sub", ""))
    if not USER_ID_PATTERN.match(sub):
        raise unauthorized("Invalid authentication token.")
    return CurrentUser(id=sub, email=claims.get("email"))


def get_current_user(authorization: str | None = Header(default=None), settings: Settings = Depends(get_settings)) -> CurrentUser:
    if settings.auth_mode == "demo":
        if settings.environment.lower() == "production":
            raise HTTPException(status_code=500, detail={"error": "misconfigured", "message": "Demo auth is not allowed in production."})
        return CurrentUser(id=DEMO_USER_ID, email="demo@aura.local", is_demo=True)
    if settings.auth_mode != "jwt":
        raise HTTPException(status_code=500, detail={"error": "misconfigured", "message": "AUTH_MODE must be 'jwt' or 'demo'."})
    if not authorization or not authorization.lower().startswith("bearer "):
        raise unauthorized("Missing bearer token.")
    return verify_token(authorization[7:].strip(), settings)
