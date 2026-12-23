from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"


def test_live_trading_is_disabled_by_default():
    body = client.get("/health").json()
    assert body["live_trading_enabled"] is False


def test_unknown_route_returns_404():
    assert client.get("/does-not-exist").status_code == 404
