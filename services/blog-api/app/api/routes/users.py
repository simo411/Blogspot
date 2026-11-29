from typing import Annotated

from fastapi import APIRouter, Path, Request, Response, status
from starlette.concurrency import run_in_threadpool

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.repositories import users as users_repo
from app.schemas import AvatarUpdate, ProfileUpdate, UserMe
from app.services import photos
from app.services.errors import NotFound

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserMe)
def read_me(user: CurrentUser):
    return user


@router.patch("/me", response_model=UserMe)
def update_me(data: ProfileUpdate, user: CurrentUser, db: DbSession):
    """Update name and/or bio. Send "bio": "" to clear the bio."""
    changes = data.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is not None:
        user.name = changes["name"]
    if "bio" in changes:
        user.bio = changes["bio"] or None
    return users_repo.save(db, user)


@router.patch("/me/avatar", response_model=UserMe)
def update_my_avatar(data: AvatarUpdate, user: CurrentUser, db: DbSession):
    # v1 let anyone change anyone's avatar via /update-avatar/:userId.
    # Now the user is whoever the token says, so you can only change your own.
    return users_repo.set_avatar(db, user, data.avatar)


@router.put(
    "/me/photo",
    response_model=UserMe,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {t: {"schema": {"type": "string", "format": "binary"}} for t in photos.UPLOAD_TYPES},
        }
    },
)
async def upload_my_photo(request: Request, user: CurrentUser, db: DbSession):
    """Upload a profile photo: send the image file itself as the request body.

    It is cropped to a square, resized and re-encoded as JPEG before being stored.
    """
    limit = get_settings().photo_max_upload_bytes
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > limit:
        raise photos.ImageTooLarge(f"photo must be at most {limit // (1024 * 1024)} MB")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > limit:
            raise photos.ImageTooLarge(f"photo must be at most {limit // (1024 * 1024)} MB")
    # Image decoding is CPU work and the DB session is synchronous: keep both off the event loop.
    jpeg = await run_in_threadpool(photos.process_photo, bytes(body), get_settings().photo_size_px)
    return await run_in_threadpool(users_repo.set_photo, db, user, jpeg, "image/jpeg")


@router.delete("/me/photo", response_model=UserMe)
def delete_my_photo(user: CurrentUser, db: DbSession):
    return users_repo.delete_photo(db, user)


@router.get("/{user_id}/photo", response_class=Response, responses={200: {"content": {"image/jpeg": {}}}})
def get_photo(user_id: Annotated[int, Path(ge=1)], db: DbSession):
    """Public: profile photos appear next to blog posts. Linked via the user's photo_url."""
    photo = users_repo.get_photo(db, user_id)
    if photo is None:
        raise NotFound("no photo")
    return Response(
        content=photo.content,
        media_type=photo.content_type,
        status_code=status.HTTP_200_OK,
        # photo_url changes (?v=...) on every upload, so each URL's content is immutable.
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
