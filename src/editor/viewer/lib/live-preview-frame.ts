import { invoke, isTauri } from "@tauri-apps/api/core";
import { parsePixelPacket } from "../../lib/editor-pixels";
import type { CanvasPreviewRequest } from "../types/preview";

export async function renderLivePreview(params: CanvasPreviewRequest) {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  return parsePixelPacket(await invoke<unknown>("l8engine_live_preview", { params }));
}
