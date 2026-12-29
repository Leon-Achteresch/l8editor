import { create } from "zustand";
import { errorMessage } from "@/lib/error-message";
import type { StudioStylesState } from "../types/studio-styles-state";
import { deleteStudioStyle, loadStudioStyles, saveStudioStyle } from "./studio-client";

export const useStudioStyles = create<StudioStylesState>()((set) => ({
  styles: [],
  status: "loading",
  error: null,
  load: async () => {
    try { set({ styles: await loadStudioStyles(), status: "ready", error: null }); }
    catch (cause) { set({ status: "failed", error: errorMessage(cause, "Die Stile konnten nicht geladen werden.") }); }
  },
  save: async (style) => {
    const saved = await saveStudioStyle(style);
    set((state) => ({ styles: state.styles.some((known) => known.id === saved.id) ? state.styles.map((known) => known.id === saved.id ? saved : known) : [...state.styles, saved] }));
  },
  remove: async (id) => {
    await deleteStudioStyle(id);
    set((state) => ({ styles: state.styles.filter((style) => style.id !== id) }));
  },
}));
