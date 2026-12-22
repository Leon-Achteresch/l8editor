let context: AudioContext | null = null;

export function previewAudioContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  context ??= new AudioContext({ latencyHint: "playback" });
  return context;
}
