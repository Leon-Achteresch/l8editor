import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import type { StudioMedia } from "../types/studio-context";
import { readMedia, readOpenProject } from "./studio-engine";

const importSchema = z.object({ comps: z.array(z.number()).default([]), items: z.array(z.number()).default([]), errors: z.array(z.string().nullable()).default([]) });

export async function importStudioFile(path: string): Promise<StudioMedia[]> {
  const { comps, items, errors } = importSchema.parse(await engineCall("file.import", { paths: [path], addToComp: false }));
  const made = new Set(comps.length ? comps : items);
  const project = await readOpenProject();
  const media = await Promise.all(project.items.filter((item) => made.has(item.id) && item.type !== "Folder").map(readMedia));
  if (!media.length) throw new Error(errors.filter(Boolean).join(" "));
  return media;
}
