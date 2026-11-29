"""Request/response shapes. Responses never include password hashes."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    email: EmailStr
    password: str = Field(min_length=8)

    @field_validator("password")
    @classmethod
    def fits_bcrypt(cls, v: str) -> str:
        if len(v.encode()) > 72:
            raise ValueError("password must be at most 72 bytes")
        return v


class LoginRequest(BaseModel):
    # A username or an email address.
    username: str = Field(min_length=1, max_length=255)
    password: str


class EmailCheckRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)


class EmailCheckResponse(BaseModel):
    email: str
    available: bool
    # Why the email can't be used (bad format, domain can't receive mail, taken).
    reason: str | None = None


class ResendVerificationRequest(BaseModel):
    # A username or an email address, whichever the user typed on the login page.
    identifier: str = Field(min_length=1, max_length=255)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=10, max_length=2000)


class MessageResponse(BaseModel):
    detail: str


class UserPublic(BaseModel):
    """What other people may see about a user (e.g. blog authors)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    username: str
    avatar: int | None
    bio: str | None
    photo_url: str | None


class UserMe(UserPublic):
    """What a logged-in user sees about themselves."""

    email: EmailStr
    email_verified: bool
    created_at: datetime


class ProfileUpdate(BaseModel):
    """PATCH /users/me: only the fields sent are changed."""

    name: str | None = Field(default=None, min_length=1, max_length=100)
    bio: str | None = Field(default=None, max_length=500)

    @field_validator("name", "bio", mode="before")
    @classmethod
    def strip(cls, v):
        # Before validation, so a name of only spaces fails min_length.
        return v.strip() if isinstance(v, str) else v


class AvatarUpdate(BaseModel):
    avatar: int = Field(ge=1, le=5)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserMe


class BlogCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=100_000)


class BlogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    body: str
    created_at: datetime
    author: UserPublic
