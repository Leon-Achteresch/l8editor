import { createContext } from "react";
import { createStore } from "zustand/vanilla";
import type { FontBatchState, FontBatchStore } from "../types/font-batch";

export const FontBatchContext = createContext<FontBatchStore | null>(null);
export function createFontBatchStore() {
  return createStore<FontBatchState>(set => ({ entries: [],
    toggle: entry => set(state => {
      const present = state.entries.some(t => t.comp === entry.comp && t.layer === entry.layer);
      return { entries: present ? state.entries.filter(t => t.comp !== entry.comp || t.layer !== entry.layer)
        : state.entries.length < 32 ? [...state.entries, entry] : state.entries };
    }),
    remove: entry => set(state => ({ entries: state.entries.filter(t => t.comp !== entry.comp || t.layer !== entry.layer) })),
    clear: () => set({ entries: [] }),
  }));
}
