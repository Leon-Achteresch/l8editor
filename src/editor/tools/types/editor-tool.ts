import type { ReactNode } from "react";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";

export interface EditorToolProps {
  comp: NonNullable<Snapshot["comp"]>;
  project: Snapshot["project"];
  busy: boolean;
  execute: ExecuteCommand;
  onClose: () => void;
}

export interface EditorToolState {
  command: string;
  run: number;
}

export interface EditorToolDialogProps {
  tool: EditorToolState | null;
  comp: Snapshot["comp"];
  project: Snapshot["project"] | null;
  busy: boolean;
  execute: ExecuteCommand;
  onClose: () => void;
}

export interface ToolDialogProps {
  title: string;
  description: string;
  submit: string;
  pendingLabel?: string;
  pending: boolean;
  disabled?: boolean;
  error?: string | null;
  note?: string;
  size?: "sm" | "md" | "lg";
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}
