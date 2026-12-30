import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";

const MODEL_MISSING = "speech-model-missing";

export async function dictate(id: string, wav: Uint8Array): Promise<string> {
  return z.string().parse(await invoke("studio_dictation", wav, { headers: { "x-dictation-id": id, "x-dictation-language": document.documentElement.lang || "de" } })).trim();
}

export function prepareDictation() {
  invoke("studio_dictation_prepare").catch((cause: unknown) => { console.error("Das Sprachmodell ließ sich nicht vorbereiten.", cause); });
}

export function stopDictation(id: string) {
  invoke("ai_cancel", { id }).catch((cause: unknown) => { console.error("Die Spracherkennung ließ sich nicht anhalten.", cause); });
}

export function lacksSpeechModel(cause: unknown) {
  return cause === MODEL_MISSING;
}
