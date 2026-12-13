import { api } from "./api";
import type { WorkspaceService } from "./workspace";

export const workspaceDefault: WorkspaceService = { mode: "account", projects: api.projects, catalog: api.catalog };
