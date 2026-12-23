import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.core import auth
from app.core.config import Settings, get_settings
from app.main import create_app
from tests.api_helpers import make_client

SECRET = "unit-test-secret-not-a-real-supabase-secret-0123456789"
SUB = "11111111-2222-3333-4444-555555555555"


def token(claims=None, key=SECRET, alg="HS256", **headers):
    base = {"sub": SUB, "aud": "authenticated", "exp": int(time.time()) + 600, "email": "a@example.com"}
    base.update(claims or {})
    return jwt.encode({k: v for k, v in base.items() if v is not None}, key, algorithm=alg, headers=headers or None)


@pytest.fixture
def secure(tmp_path):
    c, s, app = make_client(tmp_path)
    s.auth_mode, s.supabase_jwt_secret = "jwt", SECRET
    return c


def call(c, tok=None):
    return c.get("/api/strategies", headers={"Authorization": f"Bearer {tok}"} if tok else {})


def test_valid_token_accepted(secure):
    assert call(secure, token()).status_code == 200


@pytest.mark.parametrize("tok", [None, "garbage", token(key="wrong-secret-wrong-secret-wrong-secret-12345"), token({"exp": int(time.time()) - 5}),
                                 token({"aud": "other"}), token({"sub": None}), token({"sub": "../../etc"}), token({"exp": None})])
def test_bad_tokens_rejected(secure, tok):
    r = call(secure, tok)
    assert r.status_code == 401 and r.json()["error"] == "unauthorized"


def test_alg_none_and_unknown_algs_rejected(secure):
    unsigned = jwt.encode({"sub": SUB, "aud": "authenticated", "exp": int(time.time()) + 60}, None, algorithm="none")
    assert call(secure, unsigned).status_code == 401
    hs512 = jwt.encode({"sub": SUB, "aud": "authenticated", "exp": int(time.time()) + 60}, SECRET, algorithm="HS512")
    assert call(secure, hs512).status_code == 401


def test_missing_secret_means_refuse_not_allow(tmp_path):
    c, s, _ = make_client(tmp_path)
    s.auth_mode, s.supabase_jwt_secret = "jwt", ""
    assert call(c, token()).status_code == 401


def test_users_are_isolated_by_token_subject(secure):
    a, b = token(), token({"sub": "99999999-2222-3333-4444-555555555555"})
    created = secure.post("/api/strategies", json={"name": "mine", "market": "XAUUSD"}, headers={"Authorization": f"Bearer {a}"})
    assert created.status_code == 201
    sid = created.json()["id"]
    hb = {"Authorization": f"Bearer {b}"}
    assert secure.get("/api/strategies", headers=hb).json() == []
    assert secure.get(f"/api/strategies/{sid}", headers=hb).status_code == 404
    assert secure.delete(f"/api/strategies/{sid}", headers=hb).status_code == 404
    assert secure.patch(f"/api/strategies/{sid}", json={"name": "x"}, headers=hb).status_code == 404
    assert secure.get(f"/api/strategies/{sid}", headers={"Authorization": f"Bearer {a}"}).status_code == 200


def test_client_supplied_user_id_is_ignored(secure):
    a, b = token(), token({"sub": "99999999-2222-3333-4444-555555555555"})
    secure.post("/api/strategies", json={"name": "mine", "market": "XAUUSD", "user_id": "99999999-2222-3333-4444-555555555555"}, headers={"Authorization": f"Bearer {a}"})
    assert secure.get("/api/strategies", headers={"Authorization": f"Bearer {b}"}).json() == []


def test_asymmetric_jwks_path_with_local_keys(tmp_path):
    """ES256 verification using a locally generated key pair. Not tested against a real Supabase JWKS endpoint."""
    private = ec.generate_private_key(ec.SECP256R1())
    settings = Settings(supabase_url="https://example.supabase.co", auth_mode="jwt")
    tok = jwt.encode({"sub": SUB, "aud": "authenticated", "exp": int(time.time()) + 60}, private, algorithm="ES256", headers={"kid": "k1"})
    resolver = lambda t, s: (private.public_key(), ["ES256"])
    assert auth.verify_token(tok, settings, resolver).id == SUB
    other = ec.generate_private_key(ec.SECP256R1())
    with pytest.raises(Exception) as err:
        auth.verify_token(tok, settings, lambda t, s: (other.public_key(), ["ES256"]))
    assert err.value.status_code == 401


def test_production_refuses_demo_mode():
    with pytest.raises(RuntimeError):
        s = Settings(auth_mode="demo", environment="production")
        app_settings = get_settings
        # create_app reads get_settings(); emulate that with the production settings
        import app.main as m
        orig = m.get_settings
        m.get_settings = lambda: s
        try:
            create_app()
        finally:
            m.get_settings = orig


def test_demo_mode_works_outside_production(client):
    assert client.get("/api/strategies").status_code == 200
