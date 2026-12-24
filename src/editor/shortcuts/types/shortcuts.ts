import type { z } from "zod";
import type { shortcutTableSchema } from "../lib/shortcuts";
import type { EngineCommand, Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { LiveValue } from "../../playback/types/live-value";
export type ShortcutBinding = z.infer<typeof shortcutTableSchema>["commands"][number];
export interface EditorShortcutsOptions {
  snapshot: Snapshot | null;
  commands: EngineCommand[];
  bindings: ShortcutBinding[];
  busy: boolean;
  playing?: boolean;
  running?: LiveValue<boolean>;
  execute: ExecuteCommand;
  onPlayback: (shortcut?: string) => void;
  onRequest: (binding: ShortcutBinding) => void;
  onReveal: (filter: string) => void;
}
export interface PlaybackOptions {
  snapshot: Snapshot | null;
  busy: boolean;
  execute: ExecuteCommand;
  previewRevision?: number;
}
