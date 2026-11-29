"""Turn an uploaded image into a safe, small, square profile photo.

Whatever the user uploads (JPEG, PNG, WebP, GIF, a 20 MP phone photo...), we store
a center-cropped JPEG of PHOTO_SIZE_PX x PHOTO_SIZE_PX. Re-encoding means:
- we never serve user-supplied bytes back as-is (no polyglot files / scripts),
- EXIF data, including GPS location from phones, is stripped,
- every photo is a few tens of KB, whatever was uploaded.
"""

import io
import warnings

from PIL import Image, ImageOps, UnidentifiedImageError

from app.services.errors import DomainError

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
# ~6000 x 5000. Anything bigger is refused before being decoded (decompression bombs).
MAX_PIXELS = 30_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


class InvalidImage(DomainError):
    status_code = 422


class ImageTooLarge(DomainError):
    status_code = 413


def process_photo(data: bytes, size: int) -> bytes:
    if not data:
        raise InvalidImage("no image uploaded")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            img = Image.open(io.BytesIO(data))
            if img.format not in ALLOWED_FORMATS:
                raise InvalidImage("photo must be a JPEG, PNG, WebP or GIF image")
            # For JPEGs, let the decoder downscale while reading: far less memory.
            img.draft("RGB", (size * 2, size * 2))
            img = ImageOps.exif_transpose(img)  # respect phone camera rotation
            img = img.convert("RGB")
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise ImageTooLarge("image dimensions are too large") from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise InvalidImage("file is not a readable image") from exc

    img = ImageOps.fit(img, (size, size), method=Image.Resampling.LANCZOS)
    out = io.BytesIO()
    img.save(out, format="JPEG", quality=85, optimize=True, progressive=True)
    return out.getvalue()
