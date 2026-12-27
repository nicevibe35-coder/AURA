# Gemini setup

Set `GEMINI_API_KEY` in the backend repository-root `.env` only. Never set it in `NEXT_PUBLIC_*` variables or frontend files.

The Gemini model defaults to `gemini-2.5-flash` and can be changed with `GEMINI_MODEL`. Requests have a server-side timeout and per-user rate limit.

Gemini receives only:

- A typed AURA report or no report;
- The conversation messages supplied by the user;
- A system instruction that forbids market/trade/result invention.

Every evidence field in a finding must resolve to a field in the supplied report. The backend rejects unverifiable evidence. Gemini can explain hypotheses and strategy ideas, but it cannot activate or change a strategy.

## Verification

1. Put the key in the backend `.env`.
2. Restart FastAPI.
3. Call `POST /api/ai/explain` with a small report context.
4. Use the AI Command Center in the frontend.

If it is not configured, AURA returns `ai_not_configured`. Provider rejection, timeout, unavailable and rate-limit states are distinct and handled by the UI.
