"""
App settings, read from environment variables or the backend/.env file.

Keeping secrets like the database password in .env (which Git ignores)
means they never appear in the code or on GitHub.
"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    # Required: the app refuses to start without it, with a clear error.
    database_url: str = Field(description="SQLAlchemy URL for PostgreSQL")

    # Comma-separated list in .env, e.g. "http://localhost:5173"
    cors_origins: str = "http://localhost:5173"

    # Send the sign-in cookie only over HTTPS. Must be true on a real
    # (HTTPS) website; false lets it work on http://localhost in development.
    session_cookie_secure: bool = False

    # How long a sign-in lasts before the customer must sign in again.
    session_days: int = 30

    # Development-only search tools: the X-ray ranking breakdown (?xray=true)
    # and the search insights summary. Off unless SEARCH_DEV_TOOLS=true.
    search_dev_tools: bool = False

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Loads settings once and reuses them."""
    return Settings()
