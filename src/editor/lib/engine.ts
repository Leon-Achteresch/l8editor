import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { layerPropertiesSchema } from "../inspector/lib/properties";
import { viewerLayersSchema } from "../viewer/lib/scene";
import { timelineLayerDetails } from "../timeline/lib/layer-schema";
import { projectItemDetails } from "../project/lib/project-item-schema";
import { guideLineSchema } from "../viewer/guides/lib/guide-lines";
import { compMarkerSchema } from "../markers/lib/marker-schema";

export async function engineCall(command: string, params: Record<string, unknown> = {}): Promise<unknown> {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  return invoke<unknown>("l8engine_call", { command, params });
}

const addonSchema = z.object({ id: z.string(), name: z.string().nullable() });
const layerSchema = z.object({ id: z.number(), name: z.string(), type: z.string(), audioOnly: z.boolean().optional(), hasAudio: z.boolean().optional(), in: z.number(), out: z.number(), start: z.number(), stretch: z.number(), addon: addonSchema.nullable().optional(), ...timelineLayerDetails });
const viewerPinSchema = z.object({
  comp: z.number().int().positive(), name: z.string(), time: z.number().finite().nonnegative(),
});

export const snapshotSchema = z.object({
  project: z.object({ epoch: z.number().optional(), path: z.string().nullable(), dirty: z.boolean(), time: z.number(), selectedLayers: z.array(z.number()),
    selectedKeys: z.array(z.object({ layer: z.number(), prop: z.number(), time: z.number().finite() })).optional(),
    items: z.array(z.object({ id: z.number(), name: z.string(), type: z.string(), ...projectItemDetails })) }),
  layer: layerPropertiesSchema.nullable(),
  viewer: viewerLayersSchema.default([]),
  viewerPin: viewerPinSchema.nullable().optional(),
  comp: z.object({ id: z.number(), name: z.string(), addon: addonSchema.nullable().optional(), width: z.number(), height: z.number(), duration: z.number(), frameRate: z.number(), workArea: z.tuple([z.number(), z.number()]).optional(), guides: z.array(guideLineSchema).optional(), clipGroups: z.array(z.array(z.number())).optional(), markers: z.array(compMarkerSchema).optional(), layers: z.array(layerSchema), timelineTracks: z.array(z.object({
      id: z.string(), name: z.string(), kind: z.enum(["video", "audio"]), layers: z.array(z.number()),
    })).optional() }).nullable(),
});
export const commandsSchema = z.array(z.object({ id: z.string(), label: z.string(), params: z.string(), menu: z.array(z.string()).optional(), enabled: z.boolean(), why: z.string().nullable() }));
export const frameSchema = z.object({ src: z.string().startsWith("data:image/png;base64,"), time: z.number() });
export function parseParams(text: string): Record<string, unknown> {
  return z.record(z.string(), z.unknown()).parse(JSON.parse(text));
}
