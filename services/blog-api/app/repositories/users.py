"""All SQL that touches the users and user_photos tables lives here."""

from datetime import UTC, datetime

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import User, UserPhoto


def utcnow() -> datetime:
    # MySQL DATETIME has no timezone: store naive UTC, like CURRENT_TIMESTAMP does.
    return datetime.now(UTC).replace(tzinfo=None, microsecond=0)


def get_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def get_by_username(db: Session, username: str) -> User | None:
    return db.scalar(select(User).where(User.username == username))


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email))


def exists_with(db: Session, *, username: str, email: str) -> bool:
    stmt = select(User.id).where(or_(User.username == username, User.email == email)).limit(1)
    return db.scalar(stmt) is not None


def email_taken(db: Session, email: str) -> bool:
    return db.scalar(select(User.id).where(User.email == email).limit(1)) is not None


def create(db: Session, *, name: str, username: str, email: str, password_hash: str) -> User:
    user = User(name=name, username=username, email=email, password_hash=password_hash)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def save(db: Session, user: User) -> User:
    db.commit()
    db.refresh(user)
    return user


def set_avatar(db: Session, user: User, avatar: int) -> User:
    user.avatar = avatar
    return save(db, user)


def mark_email_verified(db: Session, user: User) -> User:
    user.email_verified_at = utcnow()
    return save(db, user)


def mark_verification_sent(db: Session, user: User) -> User:
    user.verification_sent_at = utcnow()
    return save(db, user)


def get_photo(db: Session, user_id: int) -> UserPhoto | None:
    return db.get(UserPhoto, user_id)


def set_photo(db: Session, user: User, content: bytes, content_type: str) -> User:
    photo = db.get(UserPhoto, user.id)
    if photo is None:
        db.add(UserPhoto(user_id=user.id, content=content, content_type=content_type))
    else:
        photo.content, photo.content_type = content, content_type
    user.photo_updated_at = utcnow()
    return save(db, user)


def delete_photo(db: Session, user: User) -> User:
    photo = db.get(UserPhoto, user.id)
    if photo is not None:
        db.delete(photo)
    user.photo_updated_at = None
    return save(db, user)
