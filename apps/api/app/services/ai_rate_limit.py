import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException

WINDOW_SECONDS = 60
MAX_REQUESTS_PER_WINDOW = 10

_requests: dict[str, deque[float]] = defaultdict(deque)
_lock = threading.Lock()


def enforce_ai_rate_limit(user_id: str) -> None:
    now = time.monotonic()
    cutoff = now - WINDOW_SECONDS
    with _lock:
        requests = _requests[user_id]
        while requests and requests[0] <= cutoff:
            requests.popleft()
        if len(requests) >= MAX_REQUESTS_PER_WINDOW:
            retry_after = max(1, int(requests[0] + WINDOW_SECONDS - now + 0.999))
            raise HTTPException(
                status_code=429,
                detail={"error": "rate_limited", "message": "AI requests are limited to 10 per minute. Please try again shortly."},
                headers={"Retry-After": str(retry_after)},
            )
        requests.append(now)
