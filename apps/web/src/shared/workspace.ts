import type { CatalogProduct, EditOp, Project, RankedProduct, RecomposeResponse, Scene } from "./types";

export type LayoutOptions = { style?: string; profileId?: string | null; preserveLocked?: boolean };

export type WorkspaceService = {
  mode: "account" | "demo";
  projects: {
    get: (id: string) => Promise<Project>;
    applyEdits: (id: string, expectedVersion: number, ops: EditOp[]) => Promise<Project>;
    updateScene: (id: string, expectedVersion: number, scene: Scene) => Promise<Project>;
    recompose?: (id: string, expectedVersion: number, options: LayoutOptions) => Promise<RecomposeResponse>;
  };
  catalog: {
    list: () => Promise<{ items: CatalogProduct[] }>;
    recommend: (options: LayoutOptions & { limit?: number }) => Promise<{ items: RankedProduct[] }>;
  };
};

export function workspaceKey(service: WorkspaceService, ...key: string[]) {
  return service.mode === "demo" ? ["demo", ...key] : key;
}

export function workspacePaths(service: WorkspaceService, id: string) {
  const demo = service.mode === "demo";
  const project = demo ? `/demo/${id}` : `/projects/${id}`;
  return { home: demo ? "/" : "/projects", editor: `${project}/editor`, shopping: `${project}/shopping-list` };
}
