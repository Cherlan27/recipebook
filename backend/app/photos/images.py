"""Turn uploaded image bytes into the two stored JPEG versions (design D3, ADR-17)."""

import io
from dataclasses import dataclass

from PIL import Image, ImageCms, ImageOps, UnidentifiedImageError
from PIL.Image import Image as PilImage

# The pixel limits are checked from the header, before anything is decoded
# (design D3): a JPEG can be decoded at a reduced size with draft(), a PNG or
# WebP cannot, so it gets a lower limit. With draft() a 50-megapixel JPEG needs
# about 93 MB instead of the 495 MB of a full decode, and 16 million PNG pixels
# stay well under the 512 MB of the app container (ADR-16).
MAX_PIXELS = {"JPEG": 64_000_000, "MPO": 64_000_000, "PNG": 16_000_000, "WEBP": 16_000_000}
# The upload limit in bytes, enforced while reading the body (route) or the file
# before it is read (import, issue #48).
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
# The formats that are opened. An MPO file, a JPEG with several pictures as some
# phones write it, is opened by the JPEG plugin and counts as a JPEG here; its
# first picture is used (design D3).
OPEN_FORMATS = ("JPEG", "PNG", "WEBP")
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
    """The header declares more pixels than the limit of its format (422)."""


@dataclass(frozen=True)
class PhotoVersions:
    """The two JPEG versions to store: `<token>-large.jpg` and `<token>-small.jpg`."""

    large: bytes
    small: bytes


def make_versions(data: bytes) -> PhotoVersions:
    """Bytes in, two JPEG versions out; raises PhotoError subclasses on refusal."""
    image = _open(data)
    try:
        _check_pixel_count(image)
        return _make(image)
    except PhotoError:
        raise
    except Exception as exc:
        # Every failure while processing is a 422, never a 500 (design D3).
        raise UndecodableImageError(MESSAGE_UNDECODABLE) from exc
    finally:
        image.close()


def _open(data: bytes) -> PilImage:
    # Pillow's own decompression-bomb limit must not hide the message on too
    # many pixels (design D3): it is switched off while only the header is
    # read, and the pixel check below refuses what it would refuse. The image
    # is decoded after that check, so the protection stays.
    bomb_limit = Image.MAX_IMAGE_PIXELS
    Image.MAX_IMAGE_PIXELS = None
    try:
        image = Image.open(io.BytesIO(data), formats=OPEN_FORMATS)
    except UnidentifiedImageError as exc:
        raise UnsupportedContentError("The content is not an image") from exc
    except Exception as exc:  # a header Pillow cannot even parse is not an image either
        raise UnsupportedContentError("The content is not an image") from exc
    finally:
        Image.MAX_IMAGE_PIXELS = bomb_limit
    return image


def _check_pixel_count(image: PilImage) -> None:
    """Refuse before decoding: the size comes from the header alone."""
    limit = MAX_PIXELS[image.format]
    pixels = image.width * image.height
    if pixels > limit:
        raise ImageTooLargeError(
            f"The photo has {pixels:,} pixels; at most {limit:,} are allowed"
        )


def _make(image: PilImage) -> PhotoVersions:
    # draft() lets a JPEG decoder work at a reduced size, so a large photo does
    # not need its full memory (design D3); an MPO counts as a JPEG here.
    if image.format in ("JPEG", "MPO"):
        image.draft(None, (VERSION_SIZES["large"], VERSION_SIZES["large"]))
    image = _normalize(image)
    image.thumbnail((VERSION_SIZES["large"], VERSION_SIZES["large"]))  # never enlarges
    image = _prepare(image)
    return PhotoVersions(
        large=_jpeg(image),
        small=_jpeg(_resized(image, VERSION_SIZES["small"])),
    )


def _normalize(image: PilImage) -> PilImage:
    """Modes the thumbnail would mishandle, fixed before the shrinking (review R4).

    A palette image shrinks without smoothing and a 16-bit grey image is
    clamped to 8 bit, so both become plain modes first. A palette image keeps
    its transparency as alpha.
    """
    if image.mode == "P":
        if "transparency" in image.info:
            return image.convert("RGBA")
        return image.convert("RGB")
    if image.mode == "I;16":
        # The high byte of every 16-bit sample is the 8-bit tone (value // 256);
        # a direct convert("L") would clamp 30000 to 255 instead.
        samples = memoryview(image.tobytes())  # little endian in memory
        return Image.frombytes("L", image.size, bytes(samples[1::2]))
    return image


def _prepare(image: PilImage) -> PilImage:
    """Straighten by the EXIF rotation, embedded profile to sRGB, transparency on white."""
    image = ImageOps.exif_transpose(image) or image
    # The profile goes first: the transparency composite drops it (review R4a).
    profile = image.info.get("icc_profile")
    if profile:
        try:
            source = ImageCms.ImageCmsProfile(io.BytesIO(profile))
            output = "RGBA" if image.mode in ("RGBA", "LA") else "RGB"
            image = ImageCms.profileToProfile(image, source, ImageCms.createProfile("sRGB"), outputMode=output)
        except Exception:
            # A color profile that cannot be read is ignored (design D3).
            pass
    if image.mode in ("RGBA", "LA", "PA") or (image.mode == "P" and "transparency" in image.info):
        rgba = image.convert("RGBA")
        white = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        image = Image.alpha_composite(white, rgba)
    if image.mode != "RGB":
        image = image.convert("RGB")
    return image


def _resized(image: PilImage, longest: int) -> PilImage:
    version = image.copy()
    version.thumbnail((longest, longest))  # never enlarges
    return version


def _jpeg(image: PilImage) -> bytes:
    # No metadata in the stored versions, in particular no location and no
    # comment: Pillow reads `comment` back from `info` when saving a JPEG
    # (design D3). The quality stays 82.
    image.info.clear()
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=JPEG_QUALITY)
    return buffer.getvalue()