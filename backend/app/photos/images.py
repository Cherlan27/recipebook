"""Turn uploaded image bytes into the two stored JPEG versions (design D3, ADR-16)."""

import io
from dataclasses import dataclass

from PIL import Image, ImageCms, ImageOps, UnidentifiedImageError
from PIL.Image import Image as PilImage

# The pixel limit is checked from the header, before anything is decoded
# (design D3): 64 million pixels are about 200 to 260 MB while decoding.
MAX_PIXELS = 64_000_000
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
# 1600 px and 800 px on the longest side; 800 px covers the ~360 px card on
# phones with two to three device pixels per CSS pixel.
VERSION_SIZES = {"large": 1600, "small": 800}
JPEG_QUALITY = 82


class PhotoError(Exception):
    """Base of the photo errors; the routes map them to 413, 415 and 422."""


class UnsupportedContentError(PhotoError):
    """The bytes are not a JPEG, PNG or WebP image (415)."""


class UndecodableImageError(PhotoError):
    """The image claims to be one but cannot be decoded, e.g. a cut-off file (422)."""


MESSAGE_UNDECODABLE = "This photo could not be read. Choose another one."


class ImageTooLargeError(PhotoError):
    """The header declares more than MAX_PIXELS pixels (422)."""


@dataclass(frozen=True)
class PhotoVersions:
    """The two JPEG versions to store: `<token>-large.jpg` and `<token>-small.jpg`."""

    large: bytes
    small: bytes


def make_versions(data: bytes) -> PhotoVersions:
    """Bytes in, two JPEG versions out; raises PhotoError subclasses on refusal."""
    image = _open(data)
    _check_pixel_count(image)
    image = _load(image)
    image = _prepare(image)
    return PhotoVersions(**{size: _version(image, longest) for size, longest in VERSION_SIZES.items()})


def _open(data: bytes) -> PilImage:
    try:
        image = Image.open(io.BytesIO(data))
    except UnidentifiedImageError as exc:
        raise UnsupportedContentError("The content is not an image") from exc
    except Exception as exc:  # a header Pillow cannot even parse is not an image either
        raise UnsupportedContentError("The content is not an image") from exc
    if image.format not in ALLOWED_FORMATS:
        raise UnsupportedContentError(f"Not an accepted image format: {image.format}")
    return image


def _check_pixel_count(image: PilImage) -> None:
    """Refuse before decoding: the size comes from the header alone."""
    width, height = image.size
    if width * height > MAX_PIXELS:
        raise ImageTooLargeError(
            f"The photo has {width * height:,} pixels; at most {MAX_PIXELS:,} are allowed"
        )


def _load(image: PilImage) -> PilImage:
    try:
        image.load()
    except Exception as exc:
        raise UndecodableImageError(MESSAGE_UNDECODABLE) from exc
    return image


def _prepare(image: PilImage) -> PilImage:
    """Straighten by the EXIF rotation, transparency on white, embedded profile to sRGB."""
    image = ImageOps.exif_transpose(image) or image
    if image.mode in ("RGBA", "LA", "PA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        white = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        image = Image.alpha_composite(white, rgba)
    profile = image.info.get("icc_profile")
    if profile:
        source = ImageCms.ImageCmsProfile(io.BytesIO(profile))
        image = ImageCms.profileToProfile(image, source, ImageCms.createProfile("sRGB"), outputMode="RGB")
    elif image.mode != "RGB":
        image = image.convert("RGB")
    return image


def _version(image: PilImage, longest: int) -> bytes:
    version = image.copy()
    version.thumbnail((longest, longest))  # never enlarges
    buffer = io.BytesIO()
    # No `exif` argument: the version carries no metadata, in particular no location.
    version.save(buffer, format="JPEG", quality=JPEG_QUALITY)
    return buffer.getvalue()