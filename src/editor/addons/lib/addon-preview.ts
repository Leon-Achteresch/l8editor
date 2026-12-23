import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { parsePixelPacket } from "../../lib/editor-pixels";
import { addonPlace, isNewAddon } from "./addon-catalog";
import type { AddonPreviewEvents, AddonPreviewRequest } from "../types/addon-preview";

const INDEX_BYTES = 4;

export const addonPlanSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  frames: z.number().int().positive(),
  rate: z.number().positive(),
  shown: z.enum(["all", "ends", "lapse"]),
  duration: z.number().positive(),
  start: z.number().nonnegative(),
  over: z.number().nonnegative(),
  safe: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  notes: z.array(z.string()),
  missing: z.array(z.string()),
});

export function readFramePacket(packet: unknown) {
  if (!(packet instanceof ArrayBuffer) || packet.byteLength <= INDEX_BYTES) throw new Error("Ungültiges Vorschaubild.");
  const end = packet.byteLength - INDEX_BYTES;
  return { index: new DataView(packet).getUint32(end, true), pixels: parsePixelPacket(packet.slice(0, end)) };
}

export async function renderAddonPreview({ target, values }: AddonPreviewRequest, { onPlan, onFrame }: AddonPreviewEvents) {
  if (!isTauri()) throw new Error("Die Vorschau gibt es nur in der Desktop-App.");
  let failure: unknown = null;
  const guarded = (read: (message: unknown) => void) => new Channel<unknown>((message) => {
    try { read(message); } catch (cause) { failure ??= cause; }
  });
  const plans = guarded((message) => onPlan(addonPlanSchema.parse(message)));
  const frames = guarded((message) => {
    const { index, pixels } = readFramePacket(message);
    onFrame(index, pixels);
  });
  const params = { ...(isNewAddon(target) ? { id: target.id } : addonPlace(target)), values };
  const done = await invoke<boolean>("l8engine_addon_preview", { params, onPlan: plans, onFrame: frames });
  if (failure) throw failure;
  return done;
}

export async function stopAddonPreview() {
  if (isTauri()) await invoke("l8engine_addon_preview_stop");
}
