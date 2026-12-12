import { open } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import { engineCall } from "../../../lib/engine";

const VIDEO_FOOTAGE_TYPES = new Set(["Video", "Image", "Image Sequence"]);

const createdSchema = z.object({ item: z.number() });

export function canCreateProxy(type: string) {
  return type === "Composition";
}

export function canChooseProxy(type: string) {
  return VIDEO_FOOTAGE_TYPES.has(type);
}

export function hasProxyActions(item: { type: string; proxy?: { enabled: boolean } }) {
  return canCreateProxy(item.type) || canChooseProxy(item.type) || item.proxy !== undefined;
}

export async function queueProxy(comp: number) {
  return createdSchema.parse(await engineCall("file.createProxy", { comp, kind: "movie" })).item;
}

export async function chooseProxyFile(name: string) {
  const path = await open({ title: `Proxy für ${name} wählen`, directory: false, multiple: false });
  return typeof path === "string" ? path : null;
}
