import { create } from "zustand";
import type { ChatPanelState } from "@/types/chat-panel";

export const useChatPanelStore = create<ChatPanelState>()((set) => ({
  open: null,
  setOpen: (open) => set({ open }),
}));
