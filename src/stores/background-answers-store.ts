import { create } from "zustand";
import type { BackgroundAnswersState } from "@/types/background-answers";

export const useBackgroundAnswersStore = create<BackgroundAnswersState>()(() => ({ answers: [], inApp: null }));
