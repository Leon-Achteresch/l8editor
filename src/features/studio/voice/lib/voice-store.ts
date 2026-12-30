import { create } from "zustand";
import type { VoiceState } from "../types/voice";

export const SILENT_VOICE: VoiceState = { phase: "idle", stream: null, startedAt: 0, problem: null, sendWanted: false };

export const useVoiceStore = create<Readonly<Record<string, VoiceState>>>()(() => ({}));
