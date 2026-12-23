import { invoke } from "@tauri-apps/api/core";
import { encodeWav, mixToMono } from "./encode-wav";

export const RECORDING_RATE = 48_000;

export async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("Aufnahmen sind auf diesem System nicht möglich.");
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
}

export function closeMicrophone(stream: MediaStream | null) {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

export async function saveRecording(parts: Blob[]): Promise<string> {
  const context = new OfflineAudioContext(1, 1, RECORDING_RATE);
  const audio = await context.decodeAudioData(await new Blob(parts, { type: parts[0]?.type }).arrayBuffer());
  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index));
  return invoke<string>("save_recording", encodeWav(mixToMono(channels), audio.sampleRate));
}
