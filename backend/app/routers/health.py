"""Health check endpoints: a quick way to confirm the API is running."""

from fastapi import APIRouter

router = APIRouter(prefix="/api/health", tags=["Health"])


@router.get("")
def health_check() -> dict[str, str]:
    """Returns a simple status. If you can see this, the API is up."""
    return {"status": "ok"}
