import type { Ref } from "react";

export interface AppHeaderProps {
  editorSlotRef: Ref<HTMLDivElement>;
  chatOpen: boolean;
  onChatToggle: () => void;
}
