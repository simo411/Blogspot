"""Email verification and richer profiles.

- users.email_verified_at: NULL until the user clicks the link we email them.
  Accounts that existed before this migration are marked verified (backfilled
  with their created_at) so nobody already signed up gets locked out.
- users.verification_sent_at: when the last link was sent, to throttle resends.
- users.bio: a short "about me".
- users.photo_updated_at: set when a photo is uploaded; also versions the photo URL
  so browsers can cache it forever.
- user_photos: the processed photo itself (a small, re-encoded JPEG). Kept in its own
  table so loading a user never drags the image bytes along, and so the API stays
  stateless (no shared disk needed when it runs as several replicas).

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-29
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

TABLE_OPTS = {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4", "mysql_collate": "utf8mb4_unicode_ci"}


def upgrade() -> None:
    op.add_column("users", sa.Column("email_verified_at", sa.DateTime, nullable=True))
    op.add_column("users", sa.Column("verification_sent_at", sa.DateTime, nullable=True))
    op.add_column("users", sa.Column("bio", sa.String(500), nullable=True))
    op.add_column("users", sa.Column("photo_updated_at", sa.DateTime, nullable=True))
    op.execute("UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL")

    op.create_table(
        "user_photos",
        sa.Column(
            "user_id",
            sa.Integer,
            sa.ForeignKey("users.id", name="fk_user_photos_user_id_users", ondelete="CASCADE"),
            primary_key=True,
            autoincrement=False,
        ),
        sa.Column("content_type", sa.String(50), nullable=False),
        # MEDIUMBLOB (16 MB) on MySQL; processed photos are ~20-80 KB.
        sa.Column("content", sa.LargeBinary().with_variant(mysql.MEDIUMBLOB(), "mysql"), nullable=False),
        **TABLE_OPTS,
    )


def downgrade() -> None:
    op.drop_table("user_photos")
    op.drop_column("users", "photo_updated_at")
    op.drop_column("users", "bio")
    op.drop_column("users", "verification_sent_at")
    op.drop_column("users", "email_verified_at")
