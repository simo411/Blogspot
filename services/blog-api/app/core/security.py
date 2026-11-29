from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from app.core.config import get_settings


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:  # malformed hash or password over bcrypt's 72-byte limit
        return False


# Every token carries a "typ" claim, so an email-verification link can never be
# used as a login token (or the other way round), even though both are signed
# with the same secret.
ACCESS = "access"
EMAIL_VERIFY = "email_verify"


def _encode(payload: dict, lifetime: timedelta) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {**payload, "iat": now, "exp": now + lifetime}
    return jwt.encode(payload, settings.jwt_secret.get_secret_value(), algorithm=settings.jwt_algorithm)


def _decode(token: str, typ: str) -> dict | None:
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret.get_secret_value(),
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp", "typ"]},
        )
    except jwt.PyJWTError:
        return None
    return payload if payload.get("typ") == typ else None


def create_access_token(user_id: int) -> str:
    minutes = get_settings().jwt_expire_minutes
    return _encode({"sub": str(user_id), "typ": ACCESS}, timedelta(minutes=minutes))


def decode_access_token(token: str) -> int | None:
    """Return the user id inside a valid token, or None if invalid or expired."""
    payload = _decode(token, ACCESS)
    try:
        return int(payload["sub"]) if payload else None
    except ValueError:
        return None


def create_email_verification_token(user_id: int, email: str) -> str:
    # The email is part of the token, so a link only verifies the address it was sent to.
    hours = get_settings().email_verify_expire_hours
    return _encode({"sub": str(user_id), "email": email, "typ": EMAIL_VERIFY}, timedelta(hours=hours))


def decode_email_verification_token(token: str) -> tuple[int, str] | None:
    """Return (user_id, email) from a valid verification token, or None."""
    payload = _decode(token, EMAIL_VERIFY)
    try:
        return (int(payload["sub"]), str(payload["email"])) if payload else None
    except (KeyError, ValueError):
        return None
