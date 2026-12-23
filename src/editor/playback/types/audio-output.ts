import type { EditorSettings } from "@/types/editor-settings";

export type AudioOutput = EditorSettings["playback"]["audioOutput"];

export interface RoutableAudioContext extends AudioContext {
  readonly sinkId: string;
  setSinkId: (id: string) => Promise<void>;
}
