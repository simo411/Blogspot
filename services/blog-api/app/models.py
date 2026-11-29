"""ORM mappings for the tables owned by the db-migrations service.

These classes describe the schema; they never create it. The schema changes only
through an Alembic migration in services/db-migrations.
"""

from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, Integer, LargeBinary, SmallInteger, String, Text, func
from sqlalchemy.dialects import mysql
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    username: Mapped[str] = mapped_column(String(50), unique=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    avatar: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    bio: Mapped[str | None] = mapped_column(String(500), nullable=True)
    photo_updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    verification_sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    blogs: Mapped[list["Blog"]] = relationship(back_populates="author", passive_deletes=True)

    @property
    def email_verified(self) -> bool:
        return self.email_verified_at is not None

    @property
    def photo_url(self) -> str | None:
        """Versioned URL: a new upload changes it, so browsers may cache each one forever."""
        if self.photo_updated_at is None:
            return None
        return f"/api/users/{self.id}/photo?v={int(self.photo_updated_at.replace(tzinfo=UTC).timestamp())}"


class UserPhoto(Base):
    """The processed profile photo. Separate table so loading a User never loads the bytes."""

    __tablename__ = "user_photos"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, autoincrement=False
    )
    content_type: Mapped[str] = mapped_column(String(50))
    content: Mapped[bytes] = mapped_column(LargeBinary().with_variant(mysql.MEDIUMBLOB(), "mysql"))


class Blog(Base):
    __tablename__ = "blogs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), index=True)

    author: Mapped[User] = relationship(back_populates="blogs", lazy="joined")
