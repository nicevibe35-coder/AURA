# Google Gemini Integration

AURA uses Google Gemini only from the FastAPI backend. The frontend sends questions and explicit application/report
context to `/api/ai/explain`; it never receives or stores the Gemini API key.

## Configuration

Set in the backend environment:

```text
GEMINI_API_KEY=<server-only key>
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_SECONDS=30
```

Restart the API after changing settings. The Settings page reports configuration status without exposing secrets.

## Required behavior

- Report facts must come only from supplied JSON.
- Gemini must label generated hypotheses and cannot present them as verified or live data.
- Strategy suggestions are explanations only; they are not saved automatically.
- The API validates output shape and evidence field paths.
- The rate limiter protects the provider endpoint.
- Missing, invalid, unavailable and rate-limited providers return explicit error states.

## Application context

Data-specific questions should receive the relevant report, market dataset metadata, backtest summary or paper-trading
summary in `report_context`. The backend must reject invented evidence paths and context that cannot be verified.

## External connection status

Configured credentials are not considered a live integration until a real provider request succeeds. Unit tests mock
Gemini and must not be reported as live-provider verification.
