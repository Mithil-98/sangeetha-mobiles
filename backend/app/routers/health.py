"""Health check endpoints: quick ways to confirm the API and database work."""

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database import get_db

router = APIRouter(prefix="/api/health", tags=["Health"])
logger = logging.getLogger(__name__)


@router.get("")
def health_check() -> dict[str, str]:
    """Returns a simple status. If you can see this, the API is up."""
    return {"status": "ok"}


@router.get("/db")
def database_health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    """Runs a tiny query to confirm the API can reach PostgreSQL."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        # Full details go to the server log only; visitors get a generic
        # message, so connection details are never exposed.
        logger.exception("Database health check failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        )
    return {"status": "ok", "database": "connected"}
