from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import CurrentUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.ai import AIExplainIn, AIExplainResponse
from app.services.ai_rate_limit import enforce_ai_rate_limit
from app.services.gemini import GeminiError, explain_with_gemini
from app.repositories.json_store import UserSpace, new_id, now_iso
from app.services.context import get_space

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/explain", response_model=AIExplainResponse)
async def explain_report(
    body: AIExplainIn,
    user: CurrentUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    space: UserSpace = Depends(get_space),
) -> AIExplainResponse:
    if not settings.gemini_api_key:
        raise HTTPException(
            status_code=503,
            detail={"error": "ai_not_configured", "message": "Gemini is not configured. Set GEMINI_API_KEY in the backend environment and restart the API."},
        )
    enforce_ai_rate_limit(user.id)
    try:
        result = await explain_with_gemini(settings, body)
    except GeminiError as exc:
        headers = {"Retry-After": exc.retry_after} if exc.retry_after else None
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": str(exc)},
            headers=headers,
        ) from exc
    response = AIExplainResponse(report_type=body.report_type, response=result)
    space.collection("ai_conversations").put({
        "id": new_id(),
        "created_at": now_iso(),
        "report_type": body.report_type,
        "messages": [message.model_dump() for message in body.messages],
        "response": result.model_dump(),
    })
    return response


@router.get("/conversations")
def conversation_history(space: UserSpace = Depends(get_space)):
    return space.collection("ai_conversations").list()[:100]
