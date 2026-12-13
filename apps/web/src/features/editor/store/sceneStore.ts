import { create } from "zustand";

import { ApiError } from "@/shared/ApiError";
import type { WorkspaceService } from "@/shared/workspace";
import { workspaceDefault } from "@/shared/workspaceDefault";
import type { CatalogProduct, EditOp, Scene } from "@/shared/types";

import { applyOp } from "../ops/applyOp";
import type { Dimensions } from "../ops/geometry";

type State = {
  projectId: string | null;
  scene: Scene | null;
  past: Scene[];
  future: Scene[];
  selectedId: string | null;
  saving: boolean;
  status: "idle" | "saved" | "failed" | "conflict";
  needsReload: boolean;
  lastError: string | null;
  lastWarnings: string[];
  load: (projectId: string, scene: Scene, products: readonly CatalogProduct[], service?: WorkspaceService) => void;
  select: (id: string | null) => void;
  dispatch: (op: EditOp) => Promise<void>;
  recompose: (args: { style?: string; profileId?: string | null }) => Promise<void>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  recover: () => Promise<void>;
  reset: () => void;
};

type Context = { service: WorkspaceService; projectId: string; scene: Scene; past: Scene[]; future: Scene[] };
type SavedScene = { scene: Scene; warnings?: string[] };

const empty = {
  projectId: null,
  scene: null,
  past: [],
  future: [],
  selectedId: null,
  saving: false,
  status: "idle",
  needsReload: false,
  lastError: null,
  lastWarnings: [],
} satisfies Partial<State>;

function retainedSelection(scene: Scene, id: string | null) {
  return scene.items.some((item) => item.id === id) ? id : null;
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "The room could not be saved.";
}

export const useSceneStore = create<State>((set, get) => {
  // A new load invalidates callbacks even if the user returns to the same project.
  let loadRevision = 0;
  let service = workspaceDefault;
  let catalog: ReadonlyMap<string, Dimensions> = new Map();
  const pendingProjects = new Set<string>();

  async function reload(projectId: string, revision: number) {
    try {
      const { scene } = await service.projects.get(projectId);
      if (revision !== loadRevision) return;
      set({
        scene, past: [], future: [], lastWarnings: [], needsReload: false,
        selectedId: retainedSelection(scene, get().selectedId),
      });
    } catch {
      if (revision === loadRevision) set({
        needsReload: true, lastError: "Could not reload the latest room. Try reloading again.",
      });
    }
  }

  async function persist(
    work: (context: Context) => Promise<SavedScene>,
    history: (context: Context) => Pick<State, "past" | "future">,
  ) {
    const state = get();
    if (state.saving || state.needsReload || !state.scene || !state.projectId ||
        pendingProjects.has(state.projectId)) return;
    const context: Context = {
      service, scene: state.scene, projectId: state.projectId, past: state.past, future: state.future,
    };
    const revision = loadRevision;
    pendingProjects.add(context.projectId);
    set({ saving: true, lastError: null });
    try {
      const result = await work(context);
      if (revision !== loadRevision) return;
      set({
        ...history(context),
        scene: result.scene,
        selectedId: retainedSelection(result.scene, get().selectedId),
        lastWarnings: result.warnings ?? [],
        status: "saved",
      });
    } catch (error) {
      if (revision !== loadRevision) return;
      if (error instanceof ApiError && error.status === 409) {
        set({ status: "conflict", needsReload: true });
        await reload(context.projectId, revision);
      } else {
        set({ status: "failed", lastError: message(error) });
      }
    } finally {
      pendingProjects.delete(context.projectId);
      if (revision === loadRevision) {
        set({ saving: false });
      } else if (get().projectId === context.projectId) {
        const activeRevision = loadRevision;
        await reload(context.projectId, activeRevision);
        if (activeRevision === loadRevision) set({ saving: false });
      }
    }
  }

  function pushHistory({ past, scene }: Context) {
    return { past: [...past, scene].slice(-50), future: [] };
  }

  return {
    ...empty,
    load: (projectId, scene, products, workspace = workspaceDefault) => {
      service = workspace;
      loadRevision += 1;
      catalog = new Map(products.map((product) => [product.id, product]));
      set({ ...empty, projectId, scene, saving: pendingProjects.has(projectId) });
    },
    select: (selectedId) => set({ selectedId }),
    dispatch: (op) => persist(
      ({ projectId, scene, service }) => {
        applyOp(scene, op, catalog);
        return service.projects.applyEdits(projectId, scene.version, [op]);
      },
      pushHistory,
    ),
    recompose: (args) => persist(
      async ({ projectId, scene, service }) => {
        if (!service.projects.recompose) throw new Error("Demo rooms use precomputed starter layouts.");
        const { project, warnings } = await service.projects.recompose(projectId, scene.version, args);
        return { scene: project.scene, warnings };
      },
      pushHistory,
    ),
    undo: async () => {
      if (!get().past.length) return;
      await persist(
        ({ projectId, scene, past, service }) => service.projects.updateScene(projectId, scene.version, past[past.length - 1]!),
        ({ past, scene, future }) => ({ past: past.slice(0, -1), future: [scene, ...future] }),
      );
    },
    redo: async () => {
      if (!get().future.length) return;
      await persist(
        ({ projectId, scene, future, service }) => service.projects.updateScene(projectId, scene.version, future[0]!),
        (context) => ({ ...pushHistory(context), future: context.future.slice(1) }),
      );
    },
    recover: async () => {
      const { projectId, saving, needsReload } = get();
      if (!projectId || saving || !needsReload) return;
      const revision = loadRevision;
      set({ saving: true, lastError: null });
      try {
        await reload(projectId, revision);
      } finally {
        if (revision === loadRevision) set({ saving: false });
      }
    },
    reset: () => {
      loadRevision += 1;
      catalog = new Map();
      set(empty);
    },
  };
});
