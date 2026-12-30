import { create } from "zustand";
import type { AiProfileList } from "../types/ai-profile-list";

export const useAiProfileList = create<AiProfileList>()(() => ({ profiles: [] }));
