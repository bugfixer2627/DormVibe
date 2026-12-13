/** Pure preview reducer. Persisted versions are assigned by the API. */

import type { EditOp, Scene, SceneItem } from "@/shared/types";

import { BOUNDARY_TOLERANCE_M, footprint, type Dimensions } from "./geometry";

export class SceneOpError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

type Catalog = ReadonlyMap<string, Dimensions>;

function findItem(items: readonly SceneItem[], id: string): SceneItem {
  const it = items.find((i) => i.id === id);
  if (!it) throw new SceneOpError("ItemNotFound", id);
  return it;
}

export function assertInRoom(item: SceneItem, scene: Scene, catalog: Catalog): void {
  const product = catalog.get(item.catalogId);
  if (!product) throw new SceneOpError("UnknownProduct", `Unknown catalog item: ${item.catalogId}`);
  const { x, y, z } = item.position;
  const { rotationYRad, scale } = item;
  if (![x, y, z, rotationYRad].every(Number.isFinite) || !(scale > 0.01 && scale <= 10) ||
     ![product.widthM, product.depthM, product.heightM].every((dimension) => Number.isFinite(dimension) && dimension > 0)) {
    throw new SceneOpError("InvalidGeometry", `Invalid furniture geometry: ${item.id}`);
  }
  const { width, depth } = footprint(product, rotationYRad, scale);
  const tol = BOUNDARY_TOLERANCE_M;
  if (Math.abs(x) + width / 2 > scene.room.widthM / 2 + tol ||
      Math.abs(z) + depth / 2 > scene.room.depthM / 2 + tol ||
      y < -tol || y + product.heightM * scale > scene.room.heightM + tol) {
    throw new SceneOpError("ItemOutsideRoom", `Furniture does not fit within the room: ${item.id}`);
  }
}

function replaceItem(
  items: readonly SceneItem[],
  id: string,
  replacement: SceneItem,
): SceneItem[] {
  let found = false;
  const out = items.map((it) => {
    if (it.id === id) {
      found = true;
      return replacement;
    }
    return it;
  });
  if (!found) throw new SceneOpError("ItemNotFound", id);
  return out;
}

export function applyOp(scene: Scene, op: EditOp, catalog: Catalog): Scene {
  let items: SceneItem[];

  switch (op.op) {
    case "MOVE_ITEM": {
      const it = findItem(scene.items, op.itemId);
      if (it.locked) throw new SceneOpError("ItemLocked", op.itemId);
      const moved: SceneItem = { ...it, position: op.to };
      assertInRoom(moved, scene, catalog);
      items = replaceItem(scene.items, op.itemId, moved);
      break;
    }
    case "ROTATE_ITEM": {
      const it = findItem(scene.items, op.itemId);
      if (it.locked) throw new SceneOpError("ItemLocked", op.itemId);
      const rotated = { ...it, rotationYRad: op.rotationYRad };
      assertInRoom(rotated, scene, catalog);
      items = replaceItem(scene.items, op.itemId, rotated);
      break;
    }
    case "ADD_ITEM": {
      if (scene.items.some((i) => i.id === op.item.id))
        throw new SceneOpError("DuplicateItemId", op.item.id);
      assertInRoom(op.item, scene, catalog);
      items = [...scene.items, op.item];
      break;
    }
    case "DELETE_ITEM": {
      const it = findItem(scene.items, op.itemId);
      if (it.locked) throw new SceneOpError("ItemLocked", op.itemId);
      items = scene.items.filter((i) => i.id !== op.itemId);
      break;
    }
    case "LOCK_ITEM": {
      const it = findItem(scene.items, op.itemId);
      items = replaceItem(scene.items, op.itemId, { ...it, locked: op.locked });
      break;
    }
    case "SWAP_ITEM": {
      const it = findItem(scene.items, op.itemId);
      if (it.locked) throw new SceneOpError("ItemLocked", op.itemId);
      const swapped = { ...it, catalogId: op.newCatalogId };
      assertInRoom(swapped, scene, catalog);
      items = replaceItem(scene.items, op.itemId, swapped);
      break;
    }
    default: {
      const _exhaustive: never = op;
      throw new SceneOpError("UnknownOp", String(_exhaustive));
    }
  }

  return { ...scene, items, version: scene.version + 1 };
}

export function applyAll(scene: Scene, ops: readonly EditOp[], catalog: Catalog): Scene {
  return ops.reduce<Scene>((acc, op) => applyOp(acc, op, catalog), scene);
}
