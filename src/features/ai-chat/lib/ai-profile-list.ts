import { create } from "zustand";
import type { AiProfile } from "../types/ai-profile";

export const useAiProfileList = create<{ profiles: AiProfile[] }>()(() => ({ profiles: [] }));
