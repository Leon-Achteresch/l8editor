import { useEditorSettings } from "@/stores/editor-settings-store";
import { routeAudio, watchAudioOutputs } from "./audio-output";

const MAX_SAMPLE_RATE = 192_000;
const REDUCED_SAMPLE_RATE = 48_000;
const ROUTING_LIMIT_MS = 400;
const LATENCY: AudioContextOptions = { latencyHint: "playback" };

let context: AudioContext | null = null;
let following = false;
let routing = Promise.resolve();

function route() {
  const current = context;
  if (current && current.state !== "closed") routing = routing.then(() => routeAudio(current));
}

export function audioRouted() {
  return Promise.race([routing, new Promise<void>((resolve) => { setTimeout(resolve, ROUTING_LIMIT_MS); })]);
}

function followAudioOutput() {
  if (following) return;
  following = true;
  watchAudioOutputs(route);
  useEditorSettings.subscribe((state, previous) => { if (state.playback !== previous.playback) route(); });
}

export function previewAudioContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  if (context && context.state !== "closed") return context;
  try {
    context = new AudioContext(LATENCY);
    if (context.sampleRate > MAX_SAMPLE_RATE) {
      void context.close();
      context = new AudioContext({ ...LATENCY, sampleRate: REDUCED_SAMPLE_RATE });
    }
    followAudioOutput();
    route();
    return context;
  } catch (cause) {
    console.error("Audioausgabe ist nicht verfügbar.", cause);
    return null;
  }
}
