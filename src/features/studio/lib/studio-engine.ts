import { emit } from "@tauri-apps/api/event";
import { z } from "zod";
import { engineCall } from "@/editor/lib/engine";
import { projectItemDetails } from "@/editor/project/lib/project-item-schema";
import type { StudioMedia } from "../types/studio-context";
import type { StudioComposition, StudioProjectItem } from "../types/studio-engine";

const ENGINE_CHANGED = "engine:changed";
const KINDS: Readonly<Record<string, StudioMedia["kind"]>> = { Video: "video", Image: "image", "Image Sequence": "image", Audio: "audio" };

const itemSchema = z.object({ id: z.number(), name: z.string(), type: z.string(), ...projectItemDetails });
const summarySchema = z.object({ path: z.string().nullable(), items: z.array(itemSchema).default([]), activeComp: z.number().nullish() });
const layersSchema = z.object({ duration: z.number(), layers: z.array(z.object({ id: z.number(), name: z.string() })) });
const metadataSchema = z.object({ item: z.object({ hasAudio: z.boolean().optional() }).nullable() });

export async function readOpenProject() {
  return summarySchema.parse(await engineCall("project.summary"));
}

export async function readComposition(comp: number): Promise<StudioComposition> {
  return layersSchema.parse(await engineCall("comp.info", { comp }));
}

export async function readMedia(item: StudioProjectItem): Promise<StudioMedia> {
  const kind = KINDS[item.type] ?? "other";
  const sound = kind === "video" ? metadataSchema.safeParse(await engineCall("item.metadata", { item: item.id })) : null;
  return {
    item: item.id, name: item.name, kind,
    seconds: kind === "image" ? null : item.duration ?? null,
    width: item.size?.[0] ?? null, height: item.size?.[1] ?? null,
    audio: kind === "audio" || (sound?.success === true && sound.data.item?.hasAudio === true),
  };
}

export async function announceEngineChange() {
  await emit(ENGINE_CHANGED);
}
