import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { editorStateSchema } from "./editor-state";
import { parseEditorPixels } from "./editor-pixels";
import type { EditorUpdate } from "../types/editor-update";

const FRAME_DELIVERY_TIMEOUT_MS = 5_000;

export async function updateEditor(params: Record<string, unknown>): Promise<EditorUpdate> {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  let receive: (value: unknown) => void = () => {};
  const packet = new Promise<unknown>((resolve) => { receive = resolve; });
  const onFrame = new Channel<unknown>((value) => receive(value));
  const state = editorStateSchema.parse(await invoke<unknown>("l8engine_editor_update", { params, onFrame }));
  if (!state.raster || state.raster.reused) return { state };
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const delivered = await Promise.race([packet, new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => reject(new Error("Die Editorvorschau wurde nicht übertragen.")), FRAME_DELIVERY_TIMEOUT_MS);
    })]);
    return { state, pixels: parseEditorPixels(delivered, state.raster.width, state.raster.height) };
  } finally { clearTimeout(timeout); }
}
