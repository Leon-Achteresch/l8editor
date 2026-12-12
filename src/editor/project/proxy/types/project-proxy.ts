import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { ProjectItem } from "../../types/project-workspace";

export interface ProjectProxyProps {
  item: ProjectItem;
  busy: boolean;
  execute: ExecuteCommand;
}

export type ProxyJobState =
  | { status: "idle" }
  | { status: "rendering"; percent: number | null }
  | { status: "failed"; message: string };

export interface ProjectProxyStatusProps {
  job: ProxyJobState;
  error: string | null;
}
