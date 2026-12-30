import { create } from "zustand";
import type { RecordingState } from "@/types/recording-state";

export const useRecordingStore = create<RecordingState>()((set) => ({
  recording: false,
  setRecording: (recording) => set({ recording }),
}));
