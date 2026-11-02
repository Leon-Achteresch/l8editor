import { invoke, isTauri } from "@tauri-apps/api/core";
import { parseEditorPixels } from "./editor-pixels";

export async function renderScrubFrame(comp: number, time: number) {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  const packet = await invoke<unknown>("l8engine_scrub_frame", { comp, time });
  if (!(packet instanceof ArrayBuffer) || packet.byteLength < 12) throw new Error("Ungültige binäre Editorvorschau.");
  const header = new DataView(packet);
  return parseEditorPixels(packet, header.getUint32(4, true), header.getUint32(8, true));
}
