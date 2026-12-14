"""Rate limiter en memoria basado en ventana deslizante por IP."""
import threading
import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request


class SlidingWindowLimiter:
    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                raise HTTPException(
                    status_code=429,
                    detail="Demasiadas solicitudes. Por favor espera un momento antes de intentar de nuevo.",
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


auth_limiter = SlidingWindowLimiter(max_requests=20, window_seconds=60)
public_order_limiter = SlidingWindowLimiter(max_requests=15, window_seconds=60)
license_limiter = SlidingWindowLimiter(max_requests=15, window_seconds=60)


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"
