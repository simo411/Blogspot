"""Sign-up, email verification and login.

Sign-up flow:
  1. check_email      the address is well-formed, its domain can receive mail, and it
                      isn't registered yet (the web app's first step).
  2. register         creates the account, unverified, and emails a link.
  3. verify_email     the link's token marks the email verified and logs the user in.
Until step 3, login refuses with 403 so the web app can offer to resend the link.
"""

from datetime import timedelta
from html import escape

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_email_verification_token,
    decode_email_verification_token,
    hash_password,
    verify_password,
)
from app.models import User
from app.repositories import users as users_repo
from app.schemas import EmailCheckResponse, UserCreate
from app.services import emails
from app.services.errors import Conflict, DomainError, Forbidden, Unauthorized

# Spend the same bcrypt time whether or not the username exists, so response
# timing doesn't reveal which usernames are registered.
_DUMMY_HASH = hash_password("timing-equaliser-not-a-real-password")

EMAIL_NOT_VERIFIED = "email not verified"


class InvalidEmail(DomainError):
    status_code = 422


class InvalidVerificationLink(DomainError):
    status_code = 400


def check_email(db: Session, email: str) -> EmailCheckResponse:
    normalised, reason = emails.normalise_and_check(email)
    if normalised is None:
        return EmailCheckResponse(email=email, available=False, reason=reason)
    if users_repo.email_taken(db, normalised):
        return EmailCheckResponse(
            email=normalised, available=False, reason="this email is already registered — try logging in"
        )
    return EmailCheckResponse(email=normalised, available=True)


def register(db: Session, data: UserCreate) -> User:
    # Same checks as step 1: clients can't skip them by calling register directly.
    email, reason = emails.normalise_and_check(data.email)
    if email is None:
        raise InvalidEmail(reason)
    if users_repo.exists_with(db, username=data.username, email=email):
        raise Conflict("username or email is already registered")
    try:
        return users_repo.create(
            db,
            name=data.name,
            username=data.username,
            email=email,
            password_hash=hash_password(data.password),
        )
    except IntegrityError as exc:  # two sign-ups racing for the same username
        db.rollback()
        raise Conflict("username or email is already registered") from exc


def verification_email(user: User) -> tuple[str, str, str]:
    """(subject, text, html) for the verification email."""
    settings = get_settings()
    token = create_email_verification_token(user.id, user.email)
    link = f"{settings.app_base_url.rstrip('/')}/verify-email?token={token}"
    hours = settings.email_verify_expire_hours
    subject = "Confirm your email for Blogspot"
    text = (
        f"Hi {user.name},\n\n"
        f"Welcome to Blogspot! Please confirm your email address by opening this link:\n\n"
        f"{link}\n\n"
        f"The link expires in {hours} hours. If you didn't sign up, you can ignore this email.\n"
    )
    html = f"""\
<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#222">
  <h2 style="color:#f1356d">Welcome to Blogspot, {escape(user.name)}!</h2>
  <p>Please confirm your email address to finish creating your account.</p>
  <p style="margin:28px 0">
    <a href="{link}" style="background:#f1356d;color:#fff;padding:12px 22px;border-radius:6px;
       text-decoration:none;font-weight:bold">Verify my email</a>
  </p>
  <p style="font-size:13px;color:#666">Or paste this link into your browser:<br>
    <a href="{link}" style="color:#f1356d;word-break:break-all">{link}</a></p>
  <p style="font-size:13px;color:#666">The link expires in {hours} hours.
    If you didn't sign up, you can ignore this email.</p>
</div>"""
    return subject, text, html


def find_by_identifier(db: Session, identifier: str) -> User | None:
    """Look a user up by email if it contains "@", else by username."""
    identifier = identifier.strip()
    if "@" in identifier:
        return users_repo.get_by_email(db, identifier)
    return users_repo.get_by_username(db, identifier)


def should_send_verification(db: Session, identifier: str) -> User | None:
    """The user to (re)send a link to, or None: unknown, already verified, or sent too recently.

    The caller answers the same way in every case, so this can't be used to find
    out which emails are registered.
    """
    user = find_by_identifier(db, identifier)
    if user is None or user.email_verified:
        return None
    cooldown = timedelta(seconds=get_settings().email_resend_cooldown_seconds)
    if user.verification_sent_at and users_repo.utcnow() - user.verification_sent_at < cooldown:
        return None
    return users_repo.mark_verification_sent(db, user)


def verify_email(db: Session, token: str) -> tuple[str, User]:
    decoded = decode_email_verification_token(token)
    if decoded is None:
        raise InvalidVerificationLink("this verification link is invalid or has expired — request a new one")
    user_id, email = decoded
    user = users_repo.get_by_id(db, user_id)
    if user is None or user.email != email:
        raise InvalidVerificationLink("this verification link is invalid or has expired — request a new one")
    if user.email_verified:
        # The link logs you in, so it only works once.
        raise InvalidVerificationLink("this email is already verified — please log in")
    users_repo.mark_email_verified(db, user)
    return create_access_token(user.id), user


def login(db: Session, identifier: str, password: str) -> tuple[str, User]:
    user = find_by_identifier(db, identifier)
    if user is None:
        verify_password(password, _DUMMY_HASH)
        raise Unauthorized("invalid username or password")
    if not verify_password(password, user.password_hash):
        raise Unauthorized("invalid username or password")
    # Only after the password is right, so this reveals nothing to a stranger.
    if not user.email_verified:
        raise Forbidden(EMAIL_NOT_VERIFIED)
    return create_access_token(user.id), user
