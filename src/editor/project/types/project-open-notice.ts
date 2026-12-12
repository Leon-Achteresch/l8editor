import type { ProjectOpenReport } from "./project-open-report";
import type { ExecuteCommand } from "../../inspector/types/properties";

export interface ProjectOpenNoticeProps {
  report: ProjectOpenReport;
  generation: number;
  execute: ExecuteCommand;
}
