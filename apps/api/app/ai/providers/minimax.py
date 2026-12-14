"""MiniMax adapter for explicitly enabled local generation."""

from __future__ import annotations

import base64
import json
from typing import Literal

import httpx

from app.core.config import get_settings

MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_RESPONSE_BYTES = 4 * ((MAX_IMAGE_BYTES + 2) // 3) + 16 * 1024
_ALLOWED_BASE_URLS = {"https://api.minimaxi.com/v1", "https://api.minimax.io/v1"}


class ImageGenerationUnavailable(RuntimeError):
    pass


class ImageGenerationFailed(RuntimeError):
    pass


def image_media_type(image: bytes) -> Literal["image/png", "image/jpeg"] | None:
    if image.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if image.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    return None


def room_generation_configured() -> bool:
    settings = get_settings()
    return (
        settings.app_env == "local"
        and settings.live_generation_enabled
        and bool(settings.minimax_api_key.strip())
        and settings.minimax_base_url.rstrip("/") in _ALLOWED_BASE_URLS
    )


def generate_room_image(prompt: str) -> bytes:
    if not room_generation_configured():
        raise ImageGenerationUnavailable("Room image generation is unavailable")

    settings = get_settings()
    payload = {
        "model": "image-01",
        "prompt": prompt,
        "aspect_ratio": "16:9",
        "n": 1,
        "prompt_optimizer": False,
        "response_format": "base64",
    }
    headers = {
        "Authorization": f"Bearer {settings.minimax_api_key}",
        "Accept-Encoding": "identity",
    }
    try:
        with (
            httpx.Client(
                base_url=settings.minimax_base_url.rstrip("/"),
                headers=headers,
                timeout=httpx.Timeout(45.0, connect=5.0),
                follow_redirects=False,
                trust_env=False,
            ) as client,
            client.stream("POST", "/image_generation", json=payload) as response,
        ):
            response.raise_for_status()
            if (
                response.headers.get("content-type", "").split(";")[0].strip().lower()
                != "application/json"
                or response.headers.get("content-encoding", "identity").lower() != "identity"
            ):
                raise ValueError("Unexpected provider response format")

            result = bytearray()
            for chunk in response.iter_raw(chunk_size=64 * 1024):
                result.extend(chunk)
                if len(result) > MAX_RESPONSE_BYTES:
                    raise ValueError("Provider response exceeded size limit")

        body = json.loads(result)
        if body["base_resp"]["status_code"] != 0:
            raise ValueError("Provider rejected generation")
        images = body["data"]["image_base64"]
        if not isinstance(images, list) or len(images) != 1 or not isinstance(images[0], str):
            raise ValueError("Expected one inline image")
        image = base64.b64decode(images[0], validate=True)
        if len(image) > MAX_IMAGE_BYTES or image_media_type(image) is None:
            raise ValueError("Unsupported image format or size")
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise ImageGenerationFailed("Room image generation failed") from None
    return image


def build_room_transform_prompt(
    room_type: str,
    style: str,
    color_palette: str,
    budget: str,
    interests: list[str],
    origin: str,
) -> str:
    interests_str = ", ".join(interests) if interests else "general"

    cultural_note = ""
    if origin and origin not in ("", "International Student"):
        cultural_note = (
            f"Incorporate subtle design elements inspired by {origin} aesthetic and culture. "
        )

    return (
        f"Interior design photo of a fully furnished {room_type}. "
        f"Style: {style}. "
        f"Color palette: {color_palette} tones. "
        f"The room reflects someone who enjoys {interests_str}. "
        f"Budget level: {budget}. "
        f"{cultural_note}"
        f"Include: appropriate bed or seating, desk or work area, "
        f"storage solutions, lighting, and decorative elements. "
        f"Photorealistic interior design photography. "
        f"Warm, inviting atmosphere. High quality render. "
        f"The room should feel personal and lived-in, not like a showroom."
    )
