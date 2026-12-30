import { create } from "zustand";
import type { VoiceState } from "../types/voice";

export const SILENT_VOICE: VoiceState = { phase: "idle", draft: null, stream: null, startedAt: 0, problem: null, sendWanted: false };

export const useVoiceStore = create<VoiceState>()(() => SILENT_VOICE);
