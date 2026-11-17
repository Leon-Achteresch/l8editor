import type { z } from "zod";
import type { projectFolderOutputsSchema } from "../lib/project-folder-outputs";

export interface ProjectFolderPreviewRequest { root: string; items: readonly number[] }
export type ProjectFolderOutputs = z.infer<typeof projectFolderOutputsSchema>;
export interface ProjectFolderPreviewContext {
  enabled: boolean;
  root: string;
  selected: readonly number[];
  revision: number;
  comp: number | undefined;
  sources: readonly { id: number; compName: string | null; outputPath: string | null }[];
}
export interface ProjectFolderOutputPreviewProps {
  data: ProjectFolderOutputs | undefined;
  pending: boolean;
  error: Error | null;
  onApply: (data: ProjectFolderOutputs) => Promise<boolean>;
}

export interface ProjectFolderOutputApplyProps {
  data: ProjectFolderOutputs;
  onApply: (data: ProjectFolderOutputs) => Promise<boolean>;
}
