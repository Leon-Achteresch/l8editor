import type { z } from "zod";
import type { snapshotSchema, commandsSchema } from "../lib/engine";
export type Snapshot = z.infer<typeof snapshotSchema>;
export type EngineCommand = z.infer<typeof commandsSchema>[number];
export interface CommandPanelProps {
  commands: EngineCommand[];
  busy: boolean;
  execute: (command: string, params?: Record<string, unknown>) => Promise<boolean>;
}
