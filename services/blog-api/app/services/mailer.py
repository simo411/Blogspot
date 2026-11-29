"""Outgoing email over SMTP.

Kept deliberately small: one function, configured entirely from env vars.
Locally every message lands in Mailpit (a fake inbox with a web UI); in a real
environment point SMTP_* at any provider (Gmail, SES, Mailgun, ...).
"""

import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.core.config import get_settings

log = logging.getLogger(__name__)


def send_email(to: str, subject: str, text: str, html: str | None = None) -> None:
    settings = get_settings()
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")

    if not settings.smtp_host:
        # No SMTP configured: log it so a developer can still click the link.
        log.warning("SMTP_HOST not set; email to %s not sent.\nSubject: %s\n\n%s", to, subject, text)
        return

    timeout = settings.smtp_timeout_seconds
    if settings.smtp_ssl:
        smtp = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=timeout)
    else:
        smtp = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=timeout)
    with smtp:
        if settings.smtp_starttls and not settings.smtp_ssl:
            smtp.starttls(context=ssl.create_default_context())
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password.get_secret_value())
        smtp.send_message(msg)
    log.info("sent email %r to %s", subject, to)


def send_email_safely(to: str, subject: str, text: str, html: str | None = None) -> None:
    """For background tasks: a mail outage must not crash anything; the user can resend."""
    try:
        send_email(to, subject, text, html)
    except Exception:
        log.exception("failed to send email %r to %s", subject, to)
