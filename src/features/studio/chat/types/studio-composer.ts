import type { LucideIcon } from "lucide-react";
import type { ReactElement, RefObject } from "react";
import type { ReferenceController } from "@/features/ai-chat/reference/types/reference-panel";
import type { StudioProvider } from "../../types/studio-provider";

export interface StudioComposerProps {
  provider: StudioProvider;
  input: RefObject<HTMLTextAreaElement | null>;
  onManageStyles: () => void;
}

export interface StudioComposerChipsProps {
  hideReference: boolean;
}

export interface StudioComposerInputProps {
  input: RefObject<HTMLTextAreaElement | null>;
  onSend: () => void;
  onManageStyles: () => void;
}

export interface StudioComposerToolsProps {
  provider: StudioProvider;
  reference: ReferenceController;
  sendable: boolean;
  onFiles: () => void;
  onManageStyles: () => void;
}

export interface StudioHintProps {
  text: string;
  children: ReactElement;
}

export interface StudioApprovalModeProps {
  icon: LucideIcon;
  name: string;
  hint: string;
}

export interface StudioModelPickerProps {
  provider: StudioProvider;
}
