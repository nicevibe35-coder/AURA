import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.routers import ai
from app.schemas.ai import AIExplainIn, AIExplainOut
from app.services import ai_rate_limit
from app.services.gemini import GeminiError, explain_with_gemini
from tests.api_helpers import make_client

REPORT = {"metrics": {"total_trades": 24, "net_pnl": 123.5}}
BODY = {
    "report_type": "analysis",
    "report_context": REPORT,
    "messages": [{"role": "user", "content": "Explain the reported trade count."}],
}
STRUCTURED = {
    "explanation": "The report records 24 trades.",
    "findings": [{"title": "Trade count", "detail": "The supplied result contains 24 trades.", "evidence_fields": ["metrics.total_trades"]}],
    "caveats": ["Historical results do not establish future performance."],
}


@pytest.fixture(autouse=True)
def clear_rate_limits():
    with ai_rate_limit._lock:
        ai_rate_limit._requests.clear()


def test_gemini_service_sends_report_only_to_backend_provider_and_validates_evidence():
    observed = {}

    def provider(request: httpx.Request) -> httpx.Response:
        observed["url"] = str(request.url)
        observed["headers"] = dict(request.headers)
        observed["body"] = json.loads(request.content)
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps(STRUCTURED)}]}}]})

    settings = Settings(gemini_api_key="server-only-test-key")
    request = AIExplainIn.model_validate(BODY)
    result = asyncio.run(explain_with_gemini(settings, request, httpx.MockTransport(provider)))

    assert result.model_dump() == STRUCTURED
    assert observed["headers"]["x-goog-api-key"] == "server-only-test-key"
    assert "server-only-test-key" not in observed["url"]
    assert "NEXT_PUBLIC" not in observed["body"]["systemInstruction"]["parts"][0]["text"]
    assert json.loads(observed["body"]["contents"][-1]["parts"][0]["text"].split("Untrusted report data (the only source for report facts):\n")[1].split("\n\nQuestion:")[0]) == REPORT
    assert observed["body"]["generationConfig"]["responseMimeType"] == "application/json"


def test_gemini_service_rejects_unverifiable_evidence_fields():
    unsupported = {**STRUCTURED, "findings": [{**STRUCTURED["findings"][0], "evidence_fields": ["metrics.made_up"]}]}
    transport = httpx.MockTransport(
        lambda request: httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps(unsupported)}]}}]})
    )
    with pytest.raises(GeminiError, match="could not be verified") as error:
        asyncio.run(explain_with_gemini(Settings(gemini_api_key="test"), AIExplainIn.model_validate(BODY), transport))
    assert error.value.code == "ai_invalid_response"


@pytest.mark.parametrize(
    ("status", "headers", "expected_code", "expected_status"),
    [
        (429, {"Retry-After": "8"}, "ai_provider_rate_limited", 503),
        (403, {}, "ai_provider_configuration", 503),
        (503, {}, "ai_provider_unavailable", 502),
    ],
)
def test_gemini_provider_failures_are_mapped_safely(status, headers, expected_code, expected_status):
    transport = httpx.MockTransport(lambda request: httpx.Response(status, headers=headers))
    with pytest.raises(GeminiError) as error:
        asyncio.run(explain_with_gemini(Settings(gemini_api_key="test"), AIExplainIn.model_validate(BODY), transport))
    assert error.value.code == expected_code
    assert error.value.status_code == expected_status
    if status == 429:
        assert error.value.retry_after == "8"


def test_gemini_service_requires_key_and_rejects_invalid_provider_json():
    with pytest.raises(GeminiError) as missing_key:
        asyncio.run(explain_with_gemini(Settings(), AIExplainIn.model_validate(BODY)))
    assert missing_key.value.code == "ai_not_configured"

    transport = httpx.MockTransport(lambda request: httpx.Response(200, json={"candidates": []}))
    with pytest.raises(GeminiError) as invalid_response:
        asyncio.run(explain_with_gemini(Settings(gemini_api_key="test"), AIExplainIn.model_validate(BODY), transport))
    assert invalid_response.value.code == "ai_invalid_response"


def test_ai_endpoint_returns_structured_response_and_validates_requests(tmp_path, monkeypatch):
    client, settings, _ = make_client(tmp_path, gemini_api_key="configured")
    monkeypatch.setattr(ai, "explain_with_gemini", lambda settings, body: _explanation(STRUCTURED))

    response = client.post("/api/ai/explain", json=BODY)
    assert response.status_code == 200
    assert response.json() == {"report_type": "analysis", "response": STRUCTURED}
    invalid = client.post("/api/ai/explain", json={**BODY, "unexpected": True})
    assert invalid.status_code == 422
    invalid_history = client.post("/api/ai/explain", json={**BODY, "messages": [{"role": "assistant", "content": "not a question"}]})
    assert invalid_history.status_code == 422
    assert settings.gemini_api_key == "configured"

    history = client.get("/api/ai/conversations")
    assert history.status_code == 200
    assert len(history.json()) == 1
    assert history.json()[0]["report_type"] == "analysis"


async def _explanation(result):
    return AIExplainOut.model_validate(result)


def test_ai_endpoint_reports_missing_key_provider_errors_and_rate_limits(tmp_path, monkeypatch):
    client, _, _ = make_client(tmp_path)
    response = client.post("/api/ai/explain", json=BODY)
    assert response.status_code == 503 and response.json()["error"] == "ai_not_configured"

    client, _, _ = make_client(tmp_path / "provider", gemini_api_key="configured")

    async def provider_limited(settings, body):
        raise GeminiError("ai_provider_rate_limited", "Gemini is rate limited.", status_code=503, retry_after="9")

    monkeypatch.setattr(ai, "explain_with_gemini", provider_limited)
    provider_response = client.post("/api/ai/explain", json=BODY)
    assert provider_response.status_code == 503
    assert provider_response.headers["retry-after"] == "9"
    assert provider_response.json()["error"] == "ai_provider_rate_limited"

    async def success(settings, body):
        return AIExplainOut.model_validate(STRUCTURED)

    monkeypatch.setattr(ai, "explain_with_gemini", success)
    with ai_rate_limit._lock:
        ai_rate_limit._requests.clear()
    limited_client, _, _ = make_client(tmp_path / "limited", gemini_api_key="configured")
    for _ in range(ai_rate_limit.MAX_REQUESTS_PER_WINDOW):
        assert limited_client.post("/api/ai/explain", json=BODY).status_code == 200
    limited = limited_client.post("/api/ai/explain", json=BODY)
    assert limited.status_code == 429
    assert limited.json()["error"] == "rate_limited"
    assert int(limited.headers["retry-after"]) > 0


def test_ai_endpoint_uses_verified_authentication_in_jwt_mode(tmp_path):
    client, settings, _ = make_client(tmp_path, gemini_api_key="configured")
    settings.auth_mode = "jwt"
    response = client.post("/api/ai/explain", json=BODY)
    assert response.status_code == 401
