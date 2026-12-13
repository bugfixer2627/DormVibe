import { applyOp, assertInRoom } from "@/features/editor/ops/applyOp";
import { ApiError } from "@/shared/ApiError";
import type { Project, Scene, SceneItem } from "@/shared/types";
import type { WorkspaceService } from "@/shared/workspace";

import { demoCatalog, type DemoRoom, demoRooms } from "./fixtures";
import { browserRoomStorage, type RoomRecord, type RoomStorage } from "./roomStorage";

const catalogue = new Map(demoCatalog.map((product) => [product.id, product]));
const examples = new Map(demoRooms.map((room) => [room.id, room]));

function object(value: unknown) {
  return value && typeof value === "object" ? value as Record<string, unknown> : undefined;
}

function validVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

export function validateDemoScene(input: unknown, baseline: Scene): Scene {
  const scene = object(input);
  const room = object(scene?.room);
  if (scene?.schemaVersion !== baseline.schemaVersion || !validVersion(scene.version) ||
      room?.widthM !== baseline.room.widthM || room.depthM !== baseline.room.depthM ||
      room.heightM !== baseline.room.heightM || !Array.isArray(scene.items)) {
    throw new ApiError(422, "This demo scene has an unsupported format.");
  }
  const ids = new Set<string>();
  const items = scene.items.map((raw: unknown): SceneItem => {
    const item = object(raw);
    const position = object(item?.position);
    if (typeof item?.id !== "string" || !item.id.length || item.id.length > 64 || ids.has(item.id) ||
        typeof item.catalogId !== "string" || !item.catalogId.length || item.catalogId.length > 64 ||
        typeof item.name !== "string" || item.name.length > 200 || typeof item.locked !== "boolean" ||
        typeof item.rotationYRad !== "number" || typeof item.scale !== "number" ||
        typeof position?.x !== "number" || typeof position.y !== "number" || typeof position.z !== "number") {
      throw new ApiError(422, "This demo scene contains an invalid furniture record.");
    }
    ids.add(item.id);
    const normalized = { id: item.id, catalogId: item.catalogId, name: item.name, locked: item.locked,
      rotationYRad: item.rotationYRad, scale: item.scale, position: { x: position.x, y: position.y, z: position.z } };
    assertInRoom(normalized, baseline, catalogue);
    return normalized;
  });
  return { ...baseline, items, version: scene.version };
}

function sceneFromRecord(stored: unknown, baseline: Scene) {
  const record = object(stored);
  const version = record?.format === 1 && validVersion(record.version) ? record.version : baseline.version;
  const starter = { ...structuredClone(baseline), version };
  if (record?.format !== 1 || record.scene === undefined) return starter;
  try {
    const scene = validateDemoScene(record.scene, baseline);
    return scene.version === version ? scene : starter;
  } catch {
    return starter;
  }
}

function nextVersion(scene: Scene) {
  const version = scene.version + 1;
  if (!validVersion(version)) throw new ApiError(422, "This demo reached its scene version limit.");
  return version;
}

function project(example: DemoRoom, scene: Scene): Project {
  return { id: example.id, name: example.name, ownerId: "", createdAt: "", updatedAt: "", scene,
    roomWidthM: scene.room.widthM, roomDepthM: scene.room.depthM, roomHeightM: scene.room.heightM };
}

function assertLockedItems(current: Scene, replacement: Scene) {
  const next = new Map(replacement.items.map((item) => [item.id, item]));
  for (const item of current.items) {
    if (!item.locked) continue;
    const candidate = next.get(item.id);
    if (!candidate || candidate.catalogId !== item.catalogId || candidate.name !== item.name ||
        candidate.rotationYRad !== item.rotationYRad || candidate.scale !== item.scale ||
        candidate.position.x !== item.position.x || candidate.position.y !== item.position.y ||
        candidate.position.z !== item.position.z) {
      throw new ApiError(422, `Unlock ${item.name || item.id} before changing or removing it.`);
    }
  }
}

export function createDemoService(storage: RoomStorage) {
  function room(id: string) {
    const example = examples.get(id);
    if (!example) throw new ApiError(404, "This demo room does not exist.");
    return example;
  }

  async function changeRoom(id: string, expectedVersion: number, update: (scene: Scene, baseline: Scene) => Scene | undefined) {
    const example = room(id);
    return storage.transact(id, (raw) => {
      const current = sceneFromRecord(raw, example.scene);
      if (current.version !== expectedVersion) throw new ApiError(409, "The room changed in another tab. Latest version loaded.");
      const version = nextVersion(current);
      const edited = update(current, example.scene);
      const record: RoomRecord = { format: 1, version };
      // A reset keeps only the revision needed for conflict detection.
      if (edited) record.scene = { ...edited, version };
      return { value: project(example, record.scene ?? { ...structuredClone(example.scene), version }), record };
    });
  }

  const workspace: WorkspaceService = {
    mode: "demo",
    projects: {
      async get(id) {
        const example = room(id);
        return storage.transact(id, (raw) => ({ value: project(example, sceneFromRecord(raw, example.scene)) }));
      },
      async applyEdits(id, expectedVersion, ops) {
        if (!ops.length) throw new ApiError(422, "Choose at least one furniture edit.");
        return changeRoom(id, expectedVersion, (scene, baseline) => {
          const edited = ops.reduce((current, op) => applyOp(current, op, catalogue), scene);
          return validateDemoScene({ ...edited, version: scene.version }, baseline);
        });
      },
      async updateScene(id, expectedVersion, candidate) {
        return changeRoom(id, expectedVersion, (scene, baseline) => {
          const replacement = validateDemoScene(candidate, baseline);
          assertLockedItems(scene, replacement);
          return replacement;
        });
      },
    },
    catalog: {
      async list() { return { items: structuredClone([...demoCatalog]) }; },
      async recommend({ style, limit = 20 }) {
        const example = demoRooms.find((room) => room.style === style) ?? demoRooms[0]!;
        const items = example.recommendations.slice(0, limit).map(({ id, distance }) => {
          const product = catalogue.get(id);
          if (!product) throw new ApiError(500, "The demo catalogue could not be loaded.");
          return { ...product, distance };
        });
        return { items };
      },
    },
  };
  return {
    workspace,
    reset: (id: string, expectedVersion: number) => changeRoom(id, expectedVersion, () => undefined),
  };
}

export const portfolioDemo = createDemoService(browserRoomStorage);
