"""
Finding out who is signed in, from the session cookie.

Use in an endpoint:
    customer: CurrentCustomer   -> the signed-in Customer, or None
    customer: SignedInCustomer  -> the signed-in Customer, or a 401 error
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import Customer, CustomerSession
from app.security import hash_token, new_session_token

SESSION_COOKIE = "sm_session"
MAX_TOKEN_LENGTH = 100  # real tokens are 43 characters; ignore anything far longer


def start_session(db: Session, response: Response, customer: Customer) -> None:
    """Signs the customer in on this browser: saves a session and sets the cookie."""
    settings = get_settings()
    now = datetime.now(UTC)
    token = new_session_token()

    # Tidy up this customer's sessions that have already expired.
    db.execute(
        delete(CustomerSession).where(
            CustomerSession.customer_id == customer.id, CustomerSession.expires_at <= now
        )
    )
    db.add(
        CustomerSession(
            customer_id=customer.id,
            token_hash=hash_token(token),
            expires_at=now + timedelta(days=settings.session_days),
        )
    )
    db.commit()

    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_days * 24 * 60 * 60,
        path="/",
        httponly=True,  # page scripts can't read it, so injected scripts can't steal it
        secure=settings.session_cookie_secure,  # HTTPS only on a real website
        samesite="lax",  # not sent with forms or requests started by other websites
    )


def end_session(db: Session, request: Request, response: Response) -> None:
    """Signs this browser out: deletes its session and clears the cookie."""
    token = request.cookies.get(SESSION_COOKIE)
    if token and len(token) <= MAX_TOKEN_LENGTH:
        db.execute(delete(CustomerSession).where(CustomerSession.token_hash == hash_token(token)))
        db.commit()
    response.delete_cookie(
        SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=get_settings().session_cookie_secure,
        samesite="lax",
    )


def get_current_customer(request: Request, db: Annotated[Session, Depends(get_db)]) -> Customer | None:
    """The customer signed in on this browser, or None."""
    token = request.cookies.get(SESSION_COOKIE)
    if not token or len(token) > MAX_TOKEN_LENGTH:
        return None
    return db.scalar(
        select(Customer)
        .join(CustomerSession, CustomerSession.customer_id == Customer.id)
        .where(
            CustomerSession.token_hash == hash_token(token),
            CustomerSession.expires_at > datetime.now(UTC),
        )
    )


CurrentCustomer = Annotated[Customer | None, Depends(get_current_customer)]


def require_customer(customer: CurrentCustomer) -> Customer:
    if customer is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in")
    return customer


SignedInCustomer = Annotated[Customer, Depends(require_customer)]
