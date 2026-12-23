import { Channel, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { ReferenceRange, ReferenceVideo } from "../types/reference-video";
import { REFERENCE_EXTENSIONS } from "./reference-file";
import { referenceVideoSchema } from "./reference-schema";

export async function chooseReferenceFile(): Promise<string | null> {
  return open({ title: "Referenzvideo auswählen", multiple: false, filters: [{ name: "Video oder Bild", extensions: [...REFERENCE_EXTENSIONS] }] });
}

export async function readReference(id: string, path: string, range: ReferenceRange | null, onProgress: (share: number) => void): Promise<ReferenceVideo> {
  const channel = new Channel<unknown>();
  channel.onmessage = (share) => {
    if (typeof share === "number") onProgress(share);
  };
  return referenceVideoSchema.parse(await invoke<unknown>("reference_analyze", { id, path, start: range?.start ?? null, end: range?.end ?? null, onProgress: channel }));
}

export async function cancelReference(id: string): Promise<void> {
  await invoke("ai_cancel", { id });
}
