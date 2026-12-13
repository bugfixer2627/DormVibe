"""Catalog boxes, yaw about +Y, and item positions at the bottom center."""

from __future__ import annotations

from math import cos, isfinite, sin

from app.contexts.catalog.domain.product import Product
from app.contexts.scene.domain.scene_graph import Room, SceneItem

BOUNDARY_TOLERANCE_M = 1e-6


def footprint(width: float, depth: float, yaw: float, scale: float = 1.0) -> tuple[float, float]:
    c, s = abs(cos(yaw)), abs(sin(yaw))
    return scale * (width * c + depth * s), scale * (width * s + depth * c)


def has_valid_geometry(item: SceneItem, product: Product) -> bool:
    p = item.position
    return (
        all(isfinite(v) for v in (p.x, p.y, p.z, item.rotation_y_rad))
        and 0.01 < item.scale <= 10
        and all(isfinite(v) and v > 0 for v in (product.width_m, product.depth_m, product.height_m))
    )


def fits_room(item: SceneItem, room: Room, product: Product) -> bool:
    if not has_valid_geometry(item, product):
        return False
    w, d = footprint(product.width_m, product.depth_m, item.rotation_y_rad, item.scale)
    p, tol = item.position, BOUNDARY_TOLERANCE_M
    return (
        abs(p.x) + w / 2 <= room.width_m / 2 + tol
        and abs(p.z) + d / 2 <= room.depth_m / 2 + tol
        and p.y >= -tol
        and p.y + product.height_m * item.scale <= room.height_m + tol
    )
