import type { z } from "zod";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type {
  handedNoteSchema, handoverFontSchema, handoverNoteSchema, handoverOverviewSchema, handoverPackageSchema, handoverStepSchema,
} from "../lib/handover-schema";

export type HandoverNoteContent = z.infer<typeof handoverNoteSchema>;
export type HandoverFont = z.infer<typeof handoverFontSchema>;
export type HandoverOverview = z.infer<typeof handoverOverviewSchema>;
export type HandoverPackage = z.infer<typeof handoverPackageSchema>;
export type HandoverStep = z.infer<typeof handoverStepSchema>;
export type HandedNote = z.infer<typeof handedNoteSchema>;

export interface PackHandoverOptions {
  path: string;
  usedOnly: boolean;
  note: HandoverNoteContent;
  onStep: (step: HandoverStep) => void;
}

export interface AcceptHandoverOptions {
  path: string;
  folder: string;
  onStep: (step: HandoverStep) => void;
}

export interface HandoverDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface AcceptHandoverDialogProps {
  path: string;
  execute: ExecuteCommand;
  onClose: () => void;
}

export interface HandoverContentsProps {
  contents: Pick<HandoverOverview, "files" | "bytes" | "missing" | "fonts">;
  unused?: number;
}

export interface HandoverListProps {
  title: string;
  entries: string[];
}

export interface HandoverNoteFieldsProps {
  note: HandoverNoteContent;
  onChange: (note: HandoverNoteContent) => void;
}

export interface HandoverNoteViewProps {
  note: HandoverNoteContent;
}

export interface HandoverProgressProps {
  label: string;
  step: HandoverStep | null;
  onCancel: () => void;
}

export interface HandoverNoticeProps {
  path: string;
}
