"""All configuration comes from environment variables (12-factor).

Compose passes them from .env; Kubernetes from a ConfigMap + Secret;
on AWS they can come from ECS task definitions or Secrets Manager. The code never changes.
"""

from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL, make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "blog-api"
    log_level: str = "info"

    # Either a full DATABASE_URL (tests, local tinkering) or the DB_* parts.
    database_url: str | None = None
    db_host: str = "localhost"
    db_port: int = 3306
    db_user: str = "blogspot"
    db_password: SecretStr = SecretStr("")
    db_name: str = "blogspot"

    # No default: the service refuses to start without a signing secret.
    jwt_secret: SecretStr = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60

    # Only needed when the frontend is served from a different origin
    # (e.g. `npm start` on :3000 without the dev proxy). Comma-separated.
    cors_origins: str = ""

    # Where the web app lives, used to build the links we email
    # (e.g. {app_base_url}/verify-email?token=...).
    app_base_url: str = "http://localhost:8080"

    # --- Email verification ---
    email_verify_expire_hours: int = 24
    # Minimum gap between two verification emails to the same account.
    email_resend_cooldown_seconds: int = 60
    # Look up the email's domain in DNS (MX/A records) before accepting it.
    # Turned off in unit tests, which use example.com addresses.
    email_check_deliverability: bool = True

    # --- Outgoing mail (SMTP) ---
    # Empty smtp_host = don't send, just log the email (handy for `uvicorn` on a laptop).
    # Locally, compose/kind point this at Mailpit, which catches every message.
    # For real delivery set e.g. smtp.gmail.com:587 + STARTTLS + an app password.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_starttls: bool = True
    smtp_ssl: bool = False
    smtp_timeout_seconds: int = 10
    mail_from: str = "Blogspot <no-reply@blogspot.local>"

    # --- Profile photos ---
    photo_max_upload_bytes: int = 5 * 1024 * 1024
    photo_size_px: int = 400

    @property
    def sqlalchemy_url(self) -> URL:
        if self.database_url:
            return make_url(self.database_url)
        return URL.create(
            "mysql+pymysql",
            username=self.db_user,
            password=self.db_password.get_secret_value(),
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
            query={"charset": "utf8mb4"},
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
