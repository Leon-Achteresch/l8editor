import { invoke, isTauri } from "@tauri-apps/api/core";
import { parsePixelPacket } from "../../lib/editor-pixels";

export async function renderScrubFrame(comp: number, time: number) {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  return parsePixelPacket(await invoke<unknown>("l8engine_scrub_frame", { comp, time }));
}
