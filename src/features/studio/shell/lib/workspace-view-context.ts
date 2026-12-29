import { createContext } from "react";
import type { WorkspaceView } from "../types/workspace-view";

export const WorkspaceViewContext = createContext<WorkspaceView>("editor");
