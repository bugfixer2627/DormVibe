import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError } from "@/shared/api";
import type { CatalogProduct, EditOp, Project, Scene } from "@/shared/types";

import { geometryFixtures } from "../ops/sceneFixtures";
import { useSceneStore } from "./sceneStore";

const initial = geometryFixtures.initial;
const products: CatalogProduct[] = Object.entries(geometryFixtures.catalog).map(([id, sizes]) => ({
  id, ...sizes, name: id, category: "", color: "#fff", priceCny: 0, retailerUrl: "",
}));
const move = { op: "MOVE_ITEM", itemId: "a", to: { x: 0.5, y: 0, z: 0 } } satisfies EditOp;
const state = useSceneStore.getState;

function project(scene: Scene, id = "one"): Project {
  return {
    id, scene, ownerId: "fixture", name: id, createdAt: "", updatedAt: "",
    roomWidthM: scene.room.widthM, roomDepthM: scene.room.depthM, roomHeightM: scene.room.heightM,
  };
}

function deferred<T>() {
  let resolve!: (result: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((success, failure) => { resolve = success; reject = failure; });
  return { promise, resolve, reject };
}

function moved(version: number): Scene {
  return { ...initial, version, items: [{ ...initial.items[0]!, position: move.to }] };
}

beforeEach(() => state().load("one", initial, products));
afterEach(() => vi.restoreAllMocks());

describe("scene persistence", () => {
  it("allows only one request during rapid input, including recompose", async () => {
    const pending = deferred<Project>();
    const edits = vi.spyOn(api.projects, "applyEdits").mockReturnValue(pending.promise);
    const recompose = vi.spyOn(api.projects, "recompose");
    const first = state().dispatch(move);
    await state().dispatch(move);
    await state().recompose({ style: "cozy" });
    expect(edits).toHaveBeenCalledExactlyOnceWith("one", 10, [move]);
    expect(recompose).not.toHaveBeenCalled();
    expect(state().scene).toEqual(initial);
    expect(state().saving).toBe(true);
    pending.resolve(project(moved(11)));
    await first;
    expect(state()).toMatchObject({ saving: false, scene: moved(11), status: "saved", past: [initial] });
  });

  it("ignores results that arrive out of order after navigating to a different project", async () => {
    const old = deferred<Project>();
    const active = deferred<Project>();
    vi.spyOn(api.projects, "applyEdits").mockReturnValueOnce(old.promise).mockReturnValueOnce(active.promise);
    const first = state().dispatch(move);
    state().load("two", { ...initial, version: 20 }, products);
    const second = state().dispatch(move);
    active.resolve(project(moved(21), "two"));
    await second;
    old.resolve(project(moved(11)));
    await first;
    expect(state()).toMatchObject({ projectId: "two", saving: false, scene: { version: 21 }, past: [{ version: 20 }] });
  });

  it("still guards the same project when revisited before a previous write settles", async () => {
    const old = deferred<Project>();
    const edits = vi.spyOn(api.projects, "applyEdits").mockReturnValue(old.promise);
    vi.spyOn(api.projects, "get").mockResolvedValue(project(moved(12)));
    const first = state().dispatch(move);
    state().reset();
    state().load("one", initial, products);
    expect(state().saving).toBe(true);
    await state().dispatch(move);
    expect(edits).toHaveBeenCalledTimes(1);
    old.resolve(project(moved(11)));
    await first;
    expect(state()).toMatchObject({ scene: moved(12), saving: false, past: [] });
  });

  it("ignores a late rejection while another project is saving", async () => {
    const old = deferred<Project>();
    const active = deferred<Project>();
    vi.spyOn(api.projects, "applyEdits").mockReturnValueOnce(old.promise).mockReturnValueOnce(active.promise);
    const first = state().dispatch(move);
    state().load("two", initial, products);
    const second = state().dispatch(move);
    old.reject(new Error("obsolete failure"));
    await first;
    expect(state()).toMatchObject({ projectId: "two", saving: true, lastError: null });
    active.resolve(project(moved(11), "two"));
    await second;
    expect(state().scene?.version).toBe(11);
  });

  it("preserves the scene and both history stacks on rejected undo and redo", async () => {
    vi.spyOn(api.projects, "applyEdits").mockResolvedValue(project(moved(11)));
    const save = vi.spyOn(api.projects, "updateScene")
      .mockRejectedValueOnce(new Error("undo failed"))
      .mockResolvedValueOnce(project({ ...initial, version: 12 }))
      .mockRejectedValueOnce(new Error("redo failed"))
      .mockResolvedValueOnce(project(moved(13)));
    await state().dispatch(move);
    await state().undo();
    expect(state()).toMatchObject({ scene: moved(11), past: [initial], future: [], status: "failed" });
    await state().undo();
    expect(save).toHaveBeenLastCalledWith("one", 11, initial);
    expect(state()).toMatchObject({ scene: { version: 12 }, past: [], future: [moved(11)] });
    await state().redo();
    expect(state()).toMatchObject({ scene: { version: 12 }, past: [], future: [moved(11)], status: "failed" });
    await state().redo();
    expect(save).toHaveBeenLastCalledWith("one", 12, moved(11));
    expect(state()).toMatchObject({ scene: moved(13), future: [], status: "saved", saving: false });
  });

  it("reloads authoritative state after a version conflict and drops stale history", async () => {
    vi.spyOn(api.projects, "applyEdits")
      .mockResolvedValueOnce(project(moved(11)))
      .mockRejectedValueOnce(new ApiError(409, { code: "SCENE_VERSION_CONFLICT" }));
    const latest = { ...initial, version: 12, items: [] };
    vi.spyOn(api.projects, "get").mockResolvedValue(project(latest));
    await state().dispatch(move);
    state().select("a");
    await state().dispatch(move);
    expect(state()).toMatchObject({
      scene: latest, past: [], future: [], selectedId: null,
      saving: false, needsReload: false, status: "conflict",
    });
  });

  it("blocks writes until a failed conflict reload is explicitly retried", async () => {
    const edits = vi.spyOn(api.projects, "applyEdits").mockRejectedValue(new ApiError(409, {}));
    vi.spyOn(api.projects, "get")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(project(moved(12)));
    await state().dispatch(move);
    expect(state()).toMatchObject({ scene: initial, needsReload: true, saving: false });
    await state().dispatch(move);
    expect(edits).toHaveBeenCalledTimes(1);
    await state().recover();
    expect(state()).toMatchObject({ scene: moved(12), needsReload: false, saving: false });
  });

  it("retains the room, selection, and history when recomposition fails", async () => {
    vi.spyOn(api.projects, "recompose").mockRejectedValue(new Error("unavailable"));
    state().select("a");
    await state().recompose({ style: "cozy" });
    expect(state()).toMatchObject({
      scene: initial, selectedId: "a", past: [], future: [], status: "failed", saving: false,
    });
  });
});

