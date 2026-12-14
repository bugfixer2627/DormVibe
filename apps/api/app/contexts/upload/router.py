"""Room concept generation and owner-only image access."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field, StringConstraints

from app.ai.providers.minimax import (
    MAX_IMAGE_BYTES,
    ImageGenerationFailed,
    ImageGenerationUnavailable,
    build_room_transform_prompt,
    generate_room_image,
    image_media_type,
    room_generation_configured,
)
from app.core.config import get_settings
from app.core.deps import CurrentUser

router = APIRouter(prefix="/transform-room", tags=["upload"])
logger = logging.getLogger(__name__)
Preference = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class TransformRoomRequest(BaseModel):
    room_type: Literal["dorm", "bedroom", "studio", "living"] = "dorm"
    style: Preference = "modern minimalist"
    color_palette: Preference = "neutral"
    budget: Preference = "mid-range"
    interests: list[Preference] = Field(default_factory=list, max_length=12)
    origin: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    room_dna: str = Field(default="", pattern=r"^(?:[CS][OF][WCB][ELPM])?$")


class TransformRoomResponse(BaseModel):
    success: bool
    image_url: str


class GenerationAvailability(BaseModel):
    status: Literal["available", "disabled", "guest"]


@router.get("/availability", response_model=GenerationAvailability)
def generation_availability(
    current_user: CurrentUser, response: Response
) -> GenerationAvailability:
    response.headers["Cache-Control"] = "private, no-store"
    if current_user.email.endswith("@guest.dormvibe.local"):
        return GenerationAvailability(status="guest")
    return GenerationAvailability(
        status="available" if room_generation_configured() else "disabled"
    )


def _image_path(user_id: str, image_id: UUID) -> Path:
    return Path(get_settings().storage_dir) / "generated" / user_id / image_id.hex


@router.get("/images/{image_id}")
def get_generated_image(image_id: UUID, current_user: CurrentUser) -> Response:
    try:
        with _image_path(current_user.id, image_id).open("rb") as stored:
            image = stored.read(MAX_IMAGE_BYTES + 1)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Image not found") from None
    media_type = image_media_type(image)
    if media_type is None or len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=404, detail="Image not found")
    return Response(
        image,
        media_type=media_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.post("", response_model=TransformRoomResponse)
def transform_room(
    body: TransformRoomRequest,
    current_user: CurrentUser,
) -> TransformRoomResponse:
    settings = get_settings()
    if not settings.live_generation_enabled:
        raise HTTPException(status_code=503, detail="Room image generation is disabled")
    if current_user.email.endswith("@guest.dormvibe.local"):
        raise HTTPException(
            status_code=403, detail="Room image generation is unavailable for guests"
        )

    style = body.style
    if body.room_dna:
        dna = body.room_dna
        if dna[0] == "C":
            style = "cozy minimalist"
        elif dna[0] == "S":
            style = "vibrant social"
        if len(dna) > 2:
            if dna[2] == "W":
                style += " warm tones"
            elif dna[2] == "C":
                style += " cool tones"
            elif dna[2] == "B":
                style += " bold expressive"

    prompt = build_room_transform_prompt(
        room_type=body.room_type,
        style=style,
        color_palette=body.color_palette,
        budget=body.budget,
        interests=body.interests,
        origin=body.origin,
    )

    try:
        image = generate_room_image(prompt)
    except ImageGenerationUnavailable:
        raise HTTPException(
            status_code=503, detail="Room image generation is unavailable"
        ) from None
    except ImageGenerationFailed:
        logger.warning("room_generation.provider_failed")
        raise HTTPException(status_code=502, detail="Room image generation failed") from None

    image_id = uuid4()
    path = _image_path(current_user.id, image_id)
    try:
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with path.open("xb") as output:
            output.write(image)
    except OSError:
        logger.error("room_generation.storage_failed")
        raise HTTPException(status_code=500, detail="Could not store room image") from None

    return TransformRoomResponse(success=True, image_url=f"/transform-room/images/{image_id}")

