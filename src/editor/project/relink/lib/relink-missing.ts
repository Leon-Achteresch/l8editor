import { open } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import type { MissingMedia, RelinkLinks, RelinkSearch } from "../types/relink";

const missingSchema = z.object({ missing: z.array(z.object({ item: z.number(), name: z.string(), path: z.string(), network: z.string().nullish() })) });

const searchSchema = z.object({
  items: z.array(z.object({
    item: z.number(),
    status: z.string(),
    candidates: z.array(z.object({ path: z.string(), confidence: z.string() })),
  })),
});

export const RELINK_UNDO_LABEL = "Fehlende Medien verknüpfen";

export async function loadMissingMedia(): Promise<MissingMedia[]> {
  return missingSchema.parse(await engineCall("footage.missing")).missing;
}

export async function searchFolder(folder: string): Promise<RelinkSearch> {
  const result = searchSchema.parse(await engineCall("file.relinkFootage", { folder, dryRun: true, wait: true }));
  const search: RelinkSearch = {};
  for (const row of result.items) {
    const match = row.status === "matched" ? row.candidates.find(candidate => candidate.confidence === "high") : undefined;
    search[row.item] = match ? { status: "matched", path: match.path } : { status: row.status === "ambiguous" ? "ambiguous" : "notFound" };
  }
  return search;
}

export function relinkSteps(links: RelinkLinks) {
  return Object.entries(links).map(([item, path]) => ({ command: "footage.relink", params: { item: Number(item), path } }));
}

export async function chooseRelinkFolder() {
  const folder = await open({ title: "Ordner mit Medien wählen", directory: true, multiple: false });
  return typeof folder === "string" ? folder : null;
}

export async function chooseRelinkFile(name: string) {
  const path = await open({ title: `${name} suchen`, directory: false, multiple: false });
  return typeof path === "string" ? path : null;
}
