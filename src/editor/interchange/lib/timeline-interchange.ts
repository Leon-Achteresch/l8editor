import { open, save } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import { TIMELINE_FORMATS } from "./timeline-formats";
import type { TimelineExportRequest } from "../types/timeline-interchange";

export const timelineImportResultSchema = z.object({
  comps: z.array(z.number()),
  missing: z.array(z.string()),
  warnings: z.array(z.string()),
});

export const timelineExportResultSchema = z.object({
  path: z.string(),
  clips: z.number(),
  prerendered: z.array(z.string()),
  warnings: z.array(z.string()),
});

const TIMELINE_FILTERS = [{ name: "Schnittliste", extensions: TIMELINE_FORMATS.map(format => format.extension) }];

export async function chooseTimelineFile() {
  return open({ title: "Schnittliste importieren", filters: TIMELINE_FILTERS, multiple: false, directory: false });
}

export async function chooseTimelineTarget(name: string, extension: string) {
  return save({ title: "Schnittliste exportieren", defaultPath: `${name}.${extension}`, filters: [{ name: "Schnittliste", extensions: [extension] }] });
}

export async function importTimeline(path: string) {
  return timelineImportResultSchema.parse(await engineCall("file.importTimeline", { path }));
}

export async function exportTimeline(request: TimelineExportRequest) {
  return timelineExportResultSchema.parse(await engineCall("file.exportTimeline", { ...request }));
}
