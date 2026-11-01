import type { z } from "zod";
import type { snapshotSchema, commandsSchema } from "../lib/engine";
import type { editorStateSchema } from "../lib/editor-state";
export type EditorState = z.infer<typeof editorStateSchema>;
export type Snapshot = z.infer<typeof snapshotSchema>;
export type EngineCommand = z.infer<typeof commandsSchema>[number];
