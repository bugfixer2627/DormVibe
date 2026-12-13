import { createContext, useContext } from "react";

import type { WorkspaceService } from "./workspace";
import { workspaceDefault } from "@/shared/workspaceDefault";

type Workspace = {
  service: WorkspaceService;
  profileId?: string | null;
  retailRegion?: string;
  exampleStyle?: string;
};

export const WorkspaceContext = createContext<Workspace>({ service: workspaceDefault });

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
