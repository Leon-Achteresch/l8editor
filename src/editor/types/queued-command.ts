import type { ExecuteCommand } from "../inspector/types/properties";

export type EditorCommandQueue = ExecuteCommand & { whenIdle: () => Promise<void> };

export interface QueuedCommand {
  command: string;
  params: Record<string, unknown>;
  generation: number;
  listeners: { resolve: (success: boolean) => void; reject: (cause: unknown) => void }[];
}
