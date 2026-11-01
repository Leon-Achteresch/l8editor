import type { z } from "zod";
import type { snapshotSchema, commandsSchema } from "../lib/engine";
export type Snapshot = z.infer<typeof snapshotSchema>;
export type EngineCommand = z.infer<typeof commandsSchema>[number];
