import { describe, expect, it, vi } from "vitest";

import { useSceneStore } from "@/features/editor/store/sceneStore";
import { listFurniture } from "@/features/shopping-list/ShoppingListPage";
import type { EditOp, SceneItem } from "@/shared/types";

import { createDemoService, validateDemoScene } from "./demoService";
import { demoCatalog, demoRooms, defaultDemoId } from "./fixtures";
import type { RoomRecord, RoomStorage } from "./roomStorage";

function setup() {
  const records = new Map<string, unknown>();
  const store: RoomStorage = {
    async transact(id, change) {
      const update = change(structuredClone(records.get(id)));
      if (update.record) records.set(id, structuredClone(update.record));
      return update.value;
    },
  };
  return { records, store, demo: createDemoService(store) };
}

const defaultRoom = demoRooms.find((room) => room.id === defaultDemoId)!;
const sofa = defaultRoom.scene.items.find((item) => item.catalogId === "sofa-mauve")!;
const lock = { op: "LOCK_ITEM", itemId: sofa.id, locked: true } satisfies EditOp;
const rotate = { op: "ROTATE_ITEM", itemId: sofa.id, rotationYRad: sofa.rotationYRad } satisfies EditOp;

describe("portfolio fixtures", () => {
  it("contains all three unique named rooms and the full seeded catalogue", () => {
    expect(demoRooms.map((example) => example.id)).toEqual(["cozy-dorm", "study-studio", "creative-retreat"]);
    expect(new Set(demoCatalog.map((product) => product.id)).size).toBe(24);
  });

  it.each(demoRooms)("$name meets the shared schema, geometry and catalogue policy", (example) => {
    expect(validateDemoScene(example.scene, example.scene)).toEqual(example.scene);
    expect(example.scene.items.length).toBeGreaterThanOrEqual(5);
    expect(example.scene.items.map((item) => item.catalogId)).not.toContain("desk-lamp");
    expect(example.scene.items.map((item) => item.catalogId)).not.toContain("pendant-light");
    expect(example.recommendations.map((product) => product.id).sort()).toEqual(demoCatalog.map((p) => p.id).sort());
    expect(example.recommendations.map((product) => product.distance))
      .toEqual(example.recommendations.map((product) => product.distance).sort((a, b) => a - b));
  });

  it("rejects duplicate items, foreign catalogue items and mismatched dimensions", () => {
    const base = defaultRoom.scene;
    expect(() => validateDemoScene({ ...base, items: [sofa, sofa] }, base)).toThrow();
    expect(() => validateDemoScene({ ...base, items: [{ ...sofa, catalogId: "missing" }] }, base)).toThrow();
    expect(() => validateDemoScene({ ...base, room: { ...base.room, widthM: 10 } }, base)).toThrow();
  });
});

describe("browser demo service", () => {
  it("supports local batches, reloads saved data and advances one version per batch", async () => {
    const { demo, store } = setup();
    const project = await demo.workspace.projects.get(defaultDemoId);
    const next = await demo.workspace.projects.applyEdits(project.id, project.scene.version, [rotate, lock]);
    expect(next.scene.version).toBe(project.scene.version + 1);
    expect(await createDemoService(store).workspace.projects.get(project.id)).toEqual(next);
  });

  it("rejects failed, locked and stale writes and leaves acknowledged data intact", async () => {
    const { demo } = setup();
    const projects = demo.workspace.projects;
    const changed = await projects.applyEdits(defaultDemoId, 1, [lock]);
    await expect(projects.applyEdits(defaultDemoId, 2, [rotate])).rejects.toThrow();
    await expect(projects.applyEdits(defaultDemoId, 1, [rotate])).rejects.toMatchObject({ status: 409 });
    await expect(projects.updateScene(defaultDemoId, 2, { ...changed.scene, items: [] })).rejects.toMatchObject({ status: 422 });
    expect(await projects.get(defaultDemoId)).toEqual(changed);
  });

  it("rejects invalid parts of a batch atomically", async () => {
    const { demo, records } = setup();
    await expect(demo.workspace.projects.applyEdits(defaultDemoId, 1, [lock, rotate])).rejects.toThrow();
    expect(records.size).toBe(0);
  });

  it("isolates rooms and clears only the selected room's edited data on reset", async () => {
    const { records, demo } = setup();
    const other = await demo.workspace.projects.get("study-studio");
    const otherItem = other.scene.items[0]!;
    await demo.workspace.projects.applyEdits(other.id, 1, [{ op: "LOCK_ITEM", itemId: otherItem.id, locked: true }]);
    await demo.workspace.projects.applyEdits(defaultDemoId, 1, [lock]);
    const reset = await demo.reset(defaultDemoId, 2);
    expect(reset.scene).toEqual({ ...defaultRoom.scene, version: 3 });
    expect(records.get(defaultDemoId)).toEqual({ format: 1, version: 3 } satisfies RoomRecord);
    expect((await demo.workspace.projects.get(other.id)).scene.items[0]!.locked).toBe(true);
  });

  it.each([[null, 1], [{ format: 99 }, 1], [{ format: 1, version: -1 }, 1],
    [{ format: 1, version: 5, scene: "invalid" }, 5]] as const)(
    "recovers safely from stored value %j",
    async (stored, expectedVersion) => {
      const { records, demo } = setup();
      records.set(defaultDemoId, stored);
      const project = await demo.workspace.projects.get(defaultDemoId);
      expect(project.scene.items).toEqual(defaultRoom.scene.items);
      expect(project.scene.version).toBe(expectedVersion);
      await expect(demo.workspace.projects.applyEdits(defaultDemoId, project.scene.version, [lock])).resolves.toBeTruthy();
    },
  );

  it("uses legitimate scene history for undo and redo without server requests", async () => {
    const { demo } = setup();
    const fetch = vi.spyOn(globalThis, "fetch");
    const store = useSceneStore.getState;
    try {
      store().load(defaultDemoId, defaultRoom.scene, demoCatalog, demo.workspace);
      await store().dispatch(lock);
      expect(store().scene?.version).toBe(2);
      await store().undo();
      expect(store().scene).toEqual({ ...defaultRoom.scene, version: 3 });
      await store().redo();
      expect(store().scene?.items.find((item) => item.id === sofa.id)?.locked).toBe(true);
      expect(store().scene?.version).toBe(4);
      await demo.workspace.catalog.recommend({ style: "cozy" });
      expect(demo.workspace.projects.recompose).toBeUndefined();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
      store().reset();
    }
  });

  it("produces shopping rows from the version actually saved", async () => {
    const { demo } = setup();
    const added: SceneItem = { ...sofa, id: "added-sofa", position: { x: 0, y: 0, z: 0 } };
    await demo.workspace.projects.applyEdits(defaultDemoId, 1, [{ op: "ADD_ITEM", item: added }]);
    const { scene } = await demo.workspace.projects.get(defaultDemoId);
    const { items } = await demo.workspace.catalog.list();
    const row = listFurniture(scene.items, items).find((line) => line.product.id === sofa.catalogId);
    expect(row?.count).toBe(2);
    expect(row?.subtotal).toBe(2 * (row?.product.priceCny ?? 0));
  });
});
