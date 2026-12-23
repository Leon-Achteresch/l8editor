import { create } from "zustand";
import type { BackupRequestState } from "@/types/project-backup";

export const useBackupRequest = create<BackupRequestState>()((set, get) => ({
  requested: null,
  opened: null,
  showOpened: (opened) => set({ opened }),
  request: (requested) => set({ requested }),
  take: () => {
    const { requested } = get();
    set({ requested: null });
    return requested;
  },
}));
