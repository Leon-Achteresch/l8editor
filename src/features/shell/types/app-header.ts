import type { Ref } from "react";

export interface AppHeaderProps {
  editorSlotRef: Ref<HTMLDivElement>;
  studio: boolean;
  chatOpen: boolean;
  onChatToggle: () => void;
}
