import type { Snapshot } from "../../../types/editor";

export type FrameExportComp = Pick<NonNullable<Snapshot["comp"]>, "name" | "frameRate">;

export type FrameExportOptions = {
  comp: FrameExportComp | null;
  time: number;
  execute: (command: string, params?: Record<string, unknown>) => Promise<boolean>;
};
