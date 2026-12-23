import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { editorStateSchema } from "./editor-state";
import { loadEffectLabels } from "../inspector/lib/effect-labels";
import { parseEditorPixels } from "./editor-pixels";
import type { EditorUpdate } from "../types/editor-update";

const FRAME_DELIVERY_TIMEOUT_MS = 5_000;

export async function updateEditor(params: Record<string, unknown>): Promise<EditorUpdate> {
  if (!isTauri()) throw new Error("Diese Funktion ist in der Desktop-App verfügbar.");
  let receive: (value: unknown) => void = () => {};
  const packet = new Promise<unknown>((resolve) => { receive = resolve; });
  const onFrame = new Channel<unknown>((value) => receive(value));
  const [update] = await Promise.all([invoke<unknown>("l8engine_editor_update", { params, onFrame }), loadEffectLabels()]);
  const state = editorStateSchema.parse(update);
  if (!state.raster || state.raster.reused) return { state };
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const late = Symbol("late");
  try {
    const delivered = await Promise.race([packet, new Promise<typeof late>((resolve) => {
      timeout = setTimeout(() => resolve(late), FRAME_DELIVERY_TIMEOUT_MS);
    })]);
    if (delivered === late) return { state, frameMissing: true };
    return { state, pixels: parseEditorPixels(delivered, state.raster.width, state.raster.height) };
  } finally { clearTimeout(timeout); }
}
