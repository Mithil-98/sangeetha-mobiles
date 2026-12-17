"""
Account endpoints: create an account, sign in, sign out, and who am I.

Sign-in uses an HttpOnly cookie (see app/auth.py), so the website never
handles the token itself and page scripts can't read it.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import CurrentCustomer, end_session, start_session
from app.database import get_db
from app.models import Customer
from app.schemas import LoginIn, RegisterIn, SessionOut
from app.security import AttemptLimiter, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Accounts"])

DbSession = Annotated[Session, Depends(get_db)]

# Wrong passwords: 5 per email address in 15 minutes, then a pause. A wider
# limit per network address slows down trying many accounts.
# (In development every request comes through Vite from 127.0.0.1, so the
# address limit is shared; it is set high enough not to get in the way.)
failed_logins_by_email = AttemptLimiter(limit=5, window_seconds=15 * 60)
failed_logins_by_address = AttemptLimiter(limit=50, window_seconds=15 * 60)
registrations_by_address = AttemptLimiter(limit=20, window_seconds=60 * 60)


def _client_address(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _too_many(seconds: int) -> HTTPException:
    return HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        detail={"code": "too_many_attempts", "retryAfter": seconds},
        headers={"Retry-After": str(seconds)},
    )


def _no_store(response: Response) -> None:
    """Account details must never be kept in a shared or browser cache."""
    response.headers["Cache-Control"] = "no-store"


@router.post("/register", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, request: Request, response: Response, db: DbSession) -> SessionOut:
    """Create an account and sign in on this browser."""
    address = _client_address(request)
    if wait := registrations_by_address.retry_after(address):
        raise _too_many(wait)

    if db.scalar(select(Customer.id).where(Customer.email == data.email)):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail={"code": "email_taken", "message": "An account with this email already exists."},
        )

    customer = Customer(
        full_name=data.full_name, email=data.email, password_hash=hash_password(data.password)
    )
    db.add(customer)
    try:
        db.flush()  # gets the new id; fails here if the same email was just registered
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail={"code": "email_taken", "message": "An account with this email already exists."},
        ) from None

    registrations_by_address.record(address)
    start_session(db, response, customer)  # commits the account and the session together
    db.refresh(customer)
    _no_store(response)
    return SessionOut(customer=customer)


@router.post("/login", response_model=SessionOut)
def login(data: LoginIn, request: Request, response: Response, db: DbSession) -> SessionOut:
    """Sign in with email and password."""
    address = _client_address(request)
    if wait := max(
        failed_logins_by_email.retry_after(data.email), failed_logins_by_address.retry_after(address)
    ):
        raise _too_many(wait)

    customer = db.scalar(select(Customer).where(Customer.email == data.email))
    # Always checks a hash, even for an unknown email, so both take as long.
    if not verify_password(customer.password_hash if customer else None, data.password) or not customer:
        failed_logins_by_email.record(data.email)
        failed_logins_by_address.record(address)
        # The same message for a wrong email or a wrong password, so this
        # can't be used to find out who has an account.
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            detail={"code": "invalid_credentials", "message": "Email or password is incorrect."},
        )

    failed_logins_by_email.reset(data.email)
    start_session(db, response, customer)
    _no_store(response)
    return SessionOut(customer=customer)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: DbSession) -> None:
    """Sign out on this browser."""
    end_session(db, request, response)


@router.get("/me", response_model=SessionOut)
def me(customer: CurrentCustomer, response: Response) -> SessionOut:
    """Who is signed in on this browser (customer is null if nobody)."""
    _no_store(response)
    return SessionOut(customer=customer)
