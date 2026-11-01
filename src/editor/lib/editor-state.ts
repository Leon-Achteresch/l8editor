import { z } from "zod";
import { commandsSchema, frameSchema, snapshotSchema } from "./engine";
import { shortcutTableSchema } from "./shortcuts";

export const editorStateSchema = z.object({
  snapshot: snapshotSchema,
  commands: commandsSchema,
  bindings: shortcutTableSchema.optional(),
  frame: frameSchema.optional(),
  error: z.string().optional(),
});

// Only these commands are known to leave rendered pixels unchanged.
const PIXEL_PRESERVING_COMMANDS = new Set(["layer.select", "keys.select", "project.summary"]);

export function preservesEditorFrame(command: string, params: Record<string, unknown>) {
  return PIXEL_PRESERVING_COMMANDS.has(command) || command === "renderQueue.export"
    || command === "renderQueue.stop" || (command === "renderQueue.render" && params.wait === false);
}

export function changesShortcutBindings(command: string) {
  // Batches can contain shortcut commands, including indirect command invocations.
  return command.startsWith("shortcuts.") || command === "engine.batch";
}
