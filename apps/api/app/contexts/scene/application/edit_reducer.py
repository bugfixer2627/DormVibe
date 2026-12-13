"""Pure scene-graph reducer.

`apply(scene, op) -> scene` is deterministic, validates invariants, and never
mutates inputs. The same algorithm runs in TypeScript at
`apps/web/src/features/editor/ops/applyOp.ts`; the two implementations are kept
in agreement via the fixture corpus under `apps/api/tests/fixtures/scene_ops/`.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable

from app.contexts.catalog.domain.product import Product, find_by_id
from app.contexts.scene.domain.geometry import fits_room, has_valid_geometry
from app.contexts.scene.domain.scene_graph import (
    AddItem,
    DeleteItem,
    EditOp,
    LockItem,
    MoveItem,
    RotateItem,
    Scene,
    SceneItem,
    SwapItem,
)


class SceneOpError(Exception):
    """Raised when an op is invalid against the current scene."""


class ItemNotFound(SceneOpError):
    pass


class DuplicateItemId(SceneOpError):
    pass


class ItemOutsideRoom(SceneOpError):
    pass


class ItemLocked(SceneOpError):
    pass


class UnknownProduct(SceneOpError):
    pass


class InvalidGeometry(SceneOpError):
    pass


CatalogLookup = Callable[[str], Product | None]


def _replace_item(
    items: list[SceneItem], target_id: str, replacement: SceneItem
) -> list[SceneItem]:
    out: list[SceneItem] = []
    found = False
    for it in items:
        if it.id == target_id:
            out.append(replacement)
            found = True
        else:
            out.append(it)
    if not found:
        raise ItemNotFound(target_id)
    return out


def _assert_in_room(item: SceneItem, scene: Scene, lookup: CatalogLookup) -> None:
    product = lookup(item.catalog_id)
    if product is None:
        raise UnknownProduct(f"Unknown catalog item: {item.catalog_id}")
    if not has_valid_geometry(item, product):
        raise InvalidGeometry(f"Invalid furniture geometry: {item.id}")
    if not fits_room(item, scene.room, product):
        raise ItemOutsideRoom(f"Furniture does not fit within the room: {item.id}")


def validate_replacement(current: Scene, candidate: Scene, lookup: CatalogLookup) -> None:
    old_items = {item.id: item for item in current.items}
    new_items = {item.id: item for item in candidate.items}
    if len(new_items) != len(candidate.items):
        raise DuplicateItemId("Replacement contains duplicate furniture IDs")
    for item in current.items:
        if item.locked and (
            (replacement := new_items.get(item.id)) is None
            or replacement.model_copy(update={"locked": True}) != item
        ):
            raise ItemLocked(f"Unlock {item.id} before changing or removing it")
    for item in candidate.items:
        old = old_items.get(item.id)
        if old is None or item != old.model_copy(update={"locked": item.locked}):
            _assert_in_room(item, candidate, lookup)


def _find(items: list[SceneItem], item_id: str) -> SceneItem:
    for it in items:
        if it.id == item_id:
            return it
    raise ItemNotFound(item_id)


def apply(scene: Scene, op: EditOp, lookup: CatalogLookup = find_by_id) -> Scene:
    """Return a new Scene with op applied. Raises SceneOpError on invalid op."""
    if isinstance(op, MoveItem):
        item = _find(scene.items, op.item_id)
        if item.locked:
            raise ItemLocked(op.item_id)
        moved = item.model_copy(update={"position": op.to})
        _assert_in_room(moved, scene, lookup)
        items = _replace_item(scene.items, op.item_id, moved)

    elif isinstance(op, RotateItem):
        item = _find(scene.items, op.item_id)
        if item.locked:
            raise ItemLocked(op.item_id)
        rotated = item.model_copy(update={"rotation_y_rad": op.rotation_y_rad})
        _assert_in_room(rotated, scene, lookup)
        items = _replace_item(scene.items, op.item_id, rotated)

    elif isinstance(op, AddItem):
        if any(it.id == op.item.id for it in scene.items):
            raise DuplicateItemId(op.item.id)
        _assert_in_room(op.item, scene, lookup)
        items = [*scene.items, op.item]

    elif isinstance(op, DeleteItem):
        item = _find(scene.items, op.item_id)
        if item.locked:
            raise ItemLocked(op.item_id)
        items = [it for it in scene.items if it.id != op.item_id]

    elif isinstance(op, LockItem):
        item = _find(scene.items, op.item_id)
        locked_item = item.model_copy(update={"locked": op.locked})
        items = _replace_item(scene.items, op.item_id, locked_item)

    elif isinstance(op, SwapItem):
        item = _find(scene.items, op.item_id)
        if item.locked:
            raise ItemLocked(op.item_id)
        # SWAP preserves transform — only the catalog reference changes.
        swapped = item.model_copy(update={"catalog_id": op.new_catalog_id})
        _assert_in_room(swapped, scene, lookup)
        items = _replace_item(scene.items, op.item_id, swapped)

    else:  # pragma: no cover - exhaustive via discriminated union
        raise SceneOpError(f"Unknown op: {op!r}")

    return scene.model_copy(update={"items": items, "version": scene.version + 1})


def apply_all(scene: Scene, ops: Iterable[EditOp], lookup: CatalogLookup = find_by_id) -> Scene:
    out = scene
    for op in ops:
        out = apply(out, op, lookup)
    return out
