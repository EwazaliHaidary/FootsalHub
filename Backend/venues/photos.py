"""Prepare images intended for public venue pages."""
from io import BytesIO
from uuid import uuid4

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image, ImageOps
from rest_framework import serializers


MAX_BYTES = 2 * 1024 * 1024
MAX_PIXELS = 20_000_000
PUBLISHED_EDGE = 2048
FORMATS = {
    "JPEG": ("image/jpeg", "jpg"),
    "PNG": ("image/png", "png"),
    "WEBP": ("image/webp", "webp"),
}


def prepare_public_photo(upload):
    if upload.size > MAX_BYTES:
        raise serializers.ValidationError("حجم تصویر باید حداکثر ۲ مگابایت باشد.")
    try:
        upload.seek(0)
        with Image.open(upload, formats=tuple(FORMATS)) as source:
            fmt = source.format
            mime, extension = FORMATS[fmt]
            if getattr(upload, "content_type", "") != mime:
                raise serializers.ValidationError("نوع فایل با قالب تصویر مطابقت ندارد.")
            if source.width * source.height > MAX_PIXELS:
                raise serializers.ValidationError("تصویر باید حداکثر ۲۰ مگاپیکسل باشد.")
            if getattr(source, "is_animated", False):
                raise serializers.ValidationError("لطفاً عکس ثابت انتخاب کنید، نه تصویر متحرک.")
            with ImageOps.exif_transpose(source) as upright:
                alpha = "A" in upright.getbands() or "transparency" in upright.info
                with upright.convert("RGBA" if fmt != "JPEG" and alpha else "RGB") as pixels:
                    pixels.thumbnail((PUBLISHED_EDGE, PUBLISHED_EDGE), Image.Resampling.LANCZOS)
                    pixels.info.clear()
                    with BytesIO() as output:
                        options = {"quality": 88} if fmt in {"JPEG", "WEBP"} else {"optimize": True}
                        pixels.save(output, format=fmt, **options)
                        if output.tell() > MAX_BYTES:
                            raise serializers.ValidationError("نسخهٔ قابل نشر بزرگ‌تر از ۲ مگابایت شد؛ عکس کوچک‌تر انتخاب کنید.")
                        return SimpleUploadedFile(f"{uuid4().hex}.{extension}", output.getvalue(), content_type=mime)
    except (OSError, Image.DecompressionBombError, ValueError) as exc:
        raise serializers.ValidationError("فایل تصویر معتبر نیست.") from exc
