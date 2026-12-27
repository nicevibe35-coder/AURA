from engine.broker.mt5 import MT5ReadOnlyAdapter


def test_mt5_adapter_reports_missing_package(monkeypatch):
    adapter = MT5ReadOnlyAdapter()
    monkeypatch.setattr(adapter, "_module", None)
    status = adapter.status()
    assert status["connected"] is False
    assert status["package_available"] is False
    assert status["verification"] == "mock_or_unavailable"
    assert status["live_orders"] is False


def test_mt5_endpoint_does_not_claim_real_connection(client):
    result = client.get("/api/mt5/status").json()
    assert result["connected"] is False
    assert result["verification"] in ("mock_or_unavailable", "terminal_not_available")
    assert result["live_orders"] is False
