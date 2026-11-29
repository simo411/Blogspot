"""Email address checks, used both by the "is this email OK?" step and by register."""

from email_validator import EmailNotValidError, validate_email

from app.core.config import get_settings


def normalise_and_check(email: str) -> tuple[str | None, str | None]:
    """Return (normalised_email, None) if the address can receive mail, else (None, reason).

    With EMAIL_CHECK_DELIVERABILITY on, the domain must exist in DNS and accept mail
    (catches typos like gmial.com). Whether the mailbox itself exists is only proven
    when the user clicks the link we send.
    """
    try:
        info = validate_email(email, check_deliverability=get_settings().email_check_deliverability)
    except EmailNotValidError as exc:
        return None, str(exc)
    return info.normalized, None
