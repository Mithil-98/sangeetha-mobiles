"""
Shared test setup.

Every test gets a database session inside a transaction that is always
rolled back afterwards, so the tests never change the real data, even
when search logging writes a row (its commit only releases a savepoint).

The tests read DATABASE_URL from backend/.env, like the app does.
"""

from collections.abc import Iterator

import pytest
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import engine


@pytest.fixture
def db() -> Iterator[Session]:
    connection = engine.connect()
    outer = connection.begin()
    session = Session(
        bind=connection,
        join_transaction_mode="create_savepoint",
        autoflush=False,
        expire_on_commit=False,
    )
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture
def dev_tools(monkeypatch):
    """Turns the development-only search tools on or off for one test."""

    def set_flag(on: bool) -> None:
        settings = get_settings().model_copy(update={"search_dev_tools": on})
        monkeypatch.setattr("app.routers.search.get_settings", lambda: settings)

    return set_flag
