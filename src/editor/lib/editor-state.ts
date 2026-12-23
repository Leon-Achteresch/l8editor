import { z } from "zod";
import { loadPropertyTexts } from "../inspector/lib/property-texts";
import { commandsSchema, frameSchema, snapshotSchema } from "./engine";
import { projectOpenReportSchema } from "../project/lib/project-open-report";
import { lottieExportResultSchema } from "../export/lib/lottie-export-result";
import { shortcutTableSchema } from "../shortcuts/lib/shortcuts";

export const editorStateSchema = z.object({
  snapshot: snapshotSchema,
  commands: commandsSchema.optional(),
  commandsRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  bindings: shortcutTableSchema.optional(),
  frame: frameSchema.optional(),
  raster: z.object({ format: z.literal("rgba"), width: z.number().int().min(1).max(960),
    height: z.number().int().min(1).max(960), time: z.number().finite().nonnegative(),
    revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(), reused: z.boolean().default(false) }).optional(),
  error: z.string().optional(),
  commandSucceeded: z.boolean().optional(),
  cancelled: z.boolean().optional(),
  projectOpenReport: projectOpenReportSchema.optional(),
  lottieExportResult: lottieExportResultSchema.optional(),
}).refine((state) => !state.projectOpenReport || state.projectOpenReport.path === state.snapshot.project.path, "Öffnungshinweise gehören zu einem anderen Projekt.");

const selectedLayerSchema = z.object({ snapshot: z.object({ layer: z.object({}) }) });

export async function readEditorState(raw: unknown) {
  if (selectedLayerSchema.safeParse(raw).success) await loadPropertyTexts();
  return editorStateSchema.parse(raw);
}

export function isViewerPinCommand(command: string) {
  return command === "view.splitLockedViewer" || command === "view.closeLockedViewer";
}

// The native update can reuse pixels for these commands while the preview source and its time stay the same.
const PIXEL_PRESERVING_COMMANDS = new Set(["layer.select", "keys.select", "project.summary", "file.save", "file.saveAs", "file.exportLottie", "comp.miniFlowchart"]);

export function preservesEditorFrame(command: string, params: Record<string, unknown>) {
  return PIXEL_PRESERVING_COMMANDS.has(command) || isViewerPinCommand(command) || command === "renderQueue.export"
    || command === "renderQueue.stop" || (command === "renderQueue.render" && params.wait === false);
}

export function changesShortcutBindings(command: string) {
  // Batches can contain shortcut commands, including indirect command invocations.
  return command.startsWith("shortcuts.") || command === "engine.batch";
}
