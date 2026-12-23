"""Image processing of the recipe photo (design D3): two JPEG versions, no metadata."""

import io
import struct
import zlib

import pytest
from PIL import Image, ImageCms
from PIL.TiffImagePlugin import IFDRational

from app.photos.images import (
    ImageTooLargeError,
    PhotoVersions,
    UndecodableImageError,
    UnsupportedContentError,
    make_versions,
)

RED = (200, 30, 30)
BLUE = (30, 30, 200)


def jpeg_bytes(size: tuple[int, int], top: tuple[int, int, int] = RED,
               bottom: tuple[int, int, int] = BLUE) -> bytes:
    image = Image.new("RGB", size)
    image.paste(top, (0, 0, size[0], size[1] // 2))
    image.paste(bottom, (0, size[1] // 2, size[0], size[1]))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG")
    return buffer.getvalue()


def png_bytes(size: tuple[int, int], transparent: bool = False) -> bytes:
    mode = "RGBA" if transparent else "RGB"
    image = Image.new(mode, size, (10, 180, 60, 0) if transparent else (10, 180, 60))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def webp_bytes(size: tuple[int, int]) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, (90, 90, 200)).save(buffer, format="WEBP")
    return buffer.getvalue()


def open_jpeg(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data))


def png_header_patched(size: tuple[int, int]) -> bytes:
    """A small, valid PNG whose IHDR declares other dimensions; the pixel data
    belongs to a 100 x 100 image, so decoding could never succeed."""
    buffer = io.BytesIO()
    Image.new("RGB", (100, 100)).save(buffer, format="PNG")
    patched = bytearray(buffer.getvalue())
    struct.pack_into(">II", patched, 16, size[0], size[1])  # width and height in IHDR
    patched[29:33] = struct.pack(">I", zlib.crc32(bytes(patched[12:29])))
    return bytes(patched)


def jpeg_header_patched(size: tuple[int, int]) -> bytes:
    """A small, valid JPEG whose SOF0 marker declares other dimensions."""
    damaged = bytearray(jpeg_bytes((100, 100)))
    start = damaged.find(b"\xff\xc0")  # the start of frame marker
    assert start > 0
    struct.pack_into(">HH", damaged, start + 5, size[1], size[0])  # height, width
    return bytes(damaged)


def mpo_bytes() -> bytes:
    """An MPO file with two pictures, the first red and the second blue,
    as some phones write a burst of shots."""
    first = Image.new("RGB", (40, 30), RED)
    second = Image.new("RGB", (40, 30), BLUE)
    buffer = io.BytesIO()
    first.save(buffer, format="MPO", save_all=True, append_images=[second])
    data = buffer.getvalue()
    assert open_jpeg(data).format == "MPO"
    return data


def jpeg_with_broken_profile() -> bytes:
    """A valid JPEG whose embedded color profile is garbage bytes."""
    buffer = io.BytesIO()
    Image.new("RGB", (400, 300), RED).save(
        buffer, format="JPEG", icc_profile=b"this is not a color profile"
    )
    return buffer.getvalue()


# Scenario "Accepted formats" (recipe-photo-api spec) on the module.
@pytest.mark.parametrize("maker", [jpeg_bytes, png_bytes, webp_bytes])
def test_accepted_formats(maker):
    versions = make_versions(maker((500, 400)))

    assert isinstance(versions, PhotoVersions)
    assert open_jpeg(versions.large).format == "JPEG"
    assert open_jpeg(versions.small).format == "JPEG"


def test_transparent_png_goes_on_white():
    versions = make_versions(png_bytes((300, 300), transparent=True))

    image = open_jpeg(versions.large)
    # The whole image was transparent, so every pixel is the white background.
    assert image.getpixel((0, 0)) == (255, 255, 255)
    assert image.getpixel((299, 299)) == (255, 255, 255)


def test_embedded_color_profile_is_converted_and_not_kept():
    profile = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
    buffer = io.BytesIO()
    Image.new("RGB", (400, 300), (120, 40, 160)).save(buffer, format="PNG", icc_profile=profile)

    versions = make_versions(buffer.getvalue())

    stored = open_jpeg(versions.large)
    assert stored.size == (400, 300)
    assert "icc_profile" not in stored.info


# Scenario "Large photo" (recipe-photo-api spec).
def test_large_photo_is_shrunk_to_both_sizes():
    versions = make_versions(jpeg_bytes((4000, 3000)))

    assert open_jpeg(versions.large).size == (1600, 1200)
    assert open_jpeg(versions.small).size == (800, 600)


# Scenario "Small photo" (recipe-photo-api spec): never enlarged.
def test_small_photo_is_not_enlarged():
    versions = make_versions(jpeg_bytes((300, 200)))

    assert open_jpeg(versions.large).size == (300, 200)
    assert open_jpeg(versions.small).size == (300, 200)


# Scenario "Rotated photo with a location" (recipe-photo-api spec), with the
# comment of task 11.1: the versions carry no EXIF data and no comment.
def test_rotated_photo_with_a_location_is_straightened_and_stripped():
    image = Image.new("RGB", (400, 300), BLUE)
    image.paste(RED, (0, 0, 60, 300))  # a red band on the left of the stored picture
    exif = Image.Exif()
    exif[0x0112] = 6  # "rotated by 90 degrees": the viewer must turn it 90 degrees clockwise
    gps = exif.get_ifd(0x8825)
    gps[0x0000] = b"\x02\x03\x00\x00"  # GPS version 2.3
    gps[0x0001] = b"N"
    gps[0x0002] = [IFDRational(31), IFDRational(8), IFDRational(13)]  # 31° 8′ 13″
    exif[0x8825] = gps
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", exif=exif, comment=b"a secret comment")
    source = buffer.getvalue()
    assert open_jpeg(source).getexif()[0x8825]  # the upload really carries GPS data
    assert open_jpeg(source).info.get("comment")  # and a comment

    versions = make_versions(source)

    for data in (versions.large, versions.small):
        stored = open_jpeg(data)
        # 90 degrees clockwise: the left band of the stored picture is on top.
        # 400 px and 300 px are both under the limits, so nothing shrinks.
        assert stored.size == (300, 400)
        top, bottom = stored.getpixel((5, 5)), stored.getpixel((5, 395))
        assert sum((a - b) ** 2 for a, b in zip(top, RED)) < sum((a - b) ** 2 for a, b in zip(top, BLUE))
        assert sum((a - b) ** 2 for a, b in zip(bottom, BLUE)) < sum((a - b) ** 2 for a, b in zip(bottom, RED))
        assert len(stored.getexif()) == 0
        assert "exif" not in stored.info
        assert not stored.info.get("comment")


# Scenario "Too many pixels" (recipe-photo-api spec): the PNG limit is 16
# million pixels. 17 million (5000 x 3400) is just over it; 400 million
# (20000 x 20000) is more than twice Pillow's own bomb limit, which must not
# hide the message on too many pixels (design D3). Both refuse from the header
# alone: the pixel data of the patched file belongs to a 100 x 100 image.
@pytest.mark.parametrize("size", [(5000, 3400), (20000, 20000)])
def test_png_header_over_the_limit_is_refused_without_decoding(size):
    with pytest.raises(ImageTooLargeError) as refusal:
        make_versions(png_header_patched(size))

    assert "pixels" in str(refusal.value)


# Scenario "Too many pixels" (recipe-photo-api spec) for a JPEG: at most 64
# million pixels; 9000 x 7200 is over the limit.
def test_jpeg_header_over_the_limit_is_refused_without_decoding():
    with pytest.raises(ImageTooLargeError):
        make_versions(jpeg_header_patched((9000, 7200)))


# Scenario "JPEG with several pictures" (recipe-photo-api spec): an MPO file,
# as some phones write it, is a JPEG; its first picture is used.
def test_mpo_uses_its_first_picture():
    versions = make_versions(mpo_bytes())

    stored = open_jpeg(versions.large)
    assert stored.size == (40, 30)
    pixel = stored.getpixel((20, 15))
    assert sum((a - b) ** 2 for a, b in zip(pixel, RED)) < sum(
        (a - b) ** 2 for a, b in zip(pixel, BLUE)
    )


# Scenario "Broken color profile" (recipe-photo-api spec): a color profile
# that cannot be read is ignored, the photo is still stored (design D3).
def test_broken_color_profile_is_ignored():
    versions = make_versions(jpeg_with_broken_profile())

    stored = open_jpeg(versions.large)
    assert stored.size == (400, 300)
    pixel = stored.getpixel((200, 150))
    assert sum((a - b) ** 2 for a, b in zip(pixel, RED)) < sum(
        (a - b) ** 2 for a, b in zip(pixel, BLUE)
    )
    assert "icc_profile" not in stored.info


# Scenario "Other content with an image type" (recipe-photo-api spec) on the module.
def test_text_content_is_refused():
    with pytest.raises(UnsupportedContentError):
        make_versions(b"This is text, not an image, no matter what the header says.")


# Scenario "Damaged image" (recipe-photo-api spec) on the module.
def test_damaged_image_is_refused():
    damaged = jpeg_bytes((400, 300))
    with pytest.raises(UndecodableImageError):
        make_versions(damaged[: len(damaged) // 2])


# Scenario "Too many pixels" (recipe-photo-api spec): the header declares more than
# 64 million pixels. The bytes after the header are garbage, so the test proves the
# image is refused from the header alone and never decoded.
def test_too_many_pixels_is_refused_without_decoding():
    # A small, valid PNG whose header is patched to declare 9000 x 9000 pixels
    # (81 million). The pixel data belongs to a 100 x 100 image, so decoding
    # could never succeed: the refusal proves the check reads the header alone.
    buffer = io.BytesIO()
    Image.new("RGB", (100, 100)).save(buffer, format="PNG")
    patched = bytearray(buffer.getvalue())
    struct.pack_into(">II", patched, 16, 9000, 9000)  # width and height in IHDR
    patched[29:33] = struct.pack(">I", zlib.crc32(bytes(patched[12:29])))

    with pytest.raises(ImageTooLargeError):
        make_versions(bytes(patched))