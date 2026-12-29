import { useEditorSettings } from "@/stores/editor-settings-store";
import type { AudioOutput, RoutableAudioContext } from "../types/audio-output";

const SYSTEM_DEFAULT = "";
const ALIASES = ["default", "communications"];

function isRoutable(context: AudioContext): context is RoutableAudioContext {
  return "setSinkId" in context;
}

export function canChooseAudioOutput() {
  return typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype;
}

export async function connectedAudioOutputs(): Promise<AudioOutput[]> {
  const devices = await navigator.mediaDevices?.enumerateDevices() ?? [];
  return devices.filter(({ kind, deviceId }) => kind === "audiooutput" && deviceId && !ALIASES.includes(deviceId))
    .map(({ deviceId, label }) => ({ id: deviceId, label: label || "Unbenanntes Gerät" }));
}

export function watchAudioOutputs(onChange: () => void) {
  const devices = navigator.mediaDevices;
  devices?.addEventListener("devicechange", onChange);
  return () => devices?.removeEventListener("devicechange", onChange);
}

export async function routeAudio(context: AudioContext) {
  if (!isRoutable(context)) return;
  try {
    const wanted = () => useEditorSettings.getState().playback.audioOutput.id;
    const outputs = wanted() ? await connectedAudioOutputs() : [];
    const target = outputs.some(({ id }) => id === wanted()) ? wanted() : SYSTEM_DEFAULT;
    if (context.state !== "closed" && context.sinkId !== target) await context.setSinkId(target);
  } catch (cause) {
    console.error("Das Ausgabegerät konnte nicht gewechselt werden.", cause);
  }
}
