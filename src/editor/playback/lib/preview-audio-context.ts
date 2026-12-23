import { useEditorSettings } from "@/stores/editor-settings-store";
import { routeAudio, watchAudioOutputs } from "./audio-output";

const MAX_SAMPLE_RATE = 192_000;
const REDUCED_SAMPLE_RATE = 48_000;
const LATENCY: AudioContextOptions = { latencyHint: "playback" };

let context: AudioContext | null = null;
let following = false;

function route() {
  if (context && context.state !== "closed") void routeAudio(context);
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
