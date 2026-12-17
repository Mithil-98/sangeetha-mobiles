"""
Password hashing, sign-in tokens and a simple limit on repeated attempts.

- Passwords are hashed with Argon2id, the algorithm recommended by OWASP
  for password storage. The hash can't be turned back into the password.
- A sign-in token is 32 random bytes. The browser keeps it in an HttpOnly
  cookie; the database keeps only its SHA-256 hash.
"""

import hashlib
import secrets
import threading
import time
from collections import defaultdict, deque

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

# Library defaults: Argon2id with the RFC 9106 recommended settings.
_hasher = PasswordHasher()

# Used when an email has no account, so a wrong email takes as long to check
# as a wrong password and response times don't reveal who has an account.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    """True if the password matches. Pass None for a missing account."""
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def new_session_token() -> str:
    """A random token for the sign-in cookie (43 URL-safe characters)."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> bytes:
    """What the database stores instead of the token itself."""
    return hashlib.sha256(token.encode()).digest()


class AttemptLimiter:
    """
    Counts recent failed attempts per key (for example an email address) and
    blocks the key once it reaches the limit, until the window has passed.

    Kept in memory, so it resets when the server restarts and isn't shared
    between several server processes. That is enough for this project; a
    production site would keep the counts in a shared store such as Redis.
    """

    def __init__(self, limit: int, window_seconds: int) -> None:
        self.limit = limit
        self.window = window_seconds
        self._attempts: defaultdict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _recent(self, key: str, now: float) -> deque[float]:
        attempts = self._attempts[key]
        while attempts and attempts[0] <= now - self.window:
            attempts.popleft()
        if not attempts:
            del self._attempts[key]  # keep memory from growing with old keys
            return deque()
        return attempts

    def retry_after(self, key: str) -> int:
        """Seconds until the key may try again (0 if it isn't blocked)."""
        now = time.monotonic()
        with self._lock:
            attempts = self._recent(key, now)
            if len(attempts) < self.limit:
                return 0
            return max(1, int(attempts[0] + self.window - now) + 1)

    def record(self, key: str) -> None:
        with self._lock:
            self._attempts[key].append(time.monotonic())

    def reset(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)
