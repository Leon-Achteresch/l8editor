import type { ReactNode } from "react";
import type { z } from "zod";
import type { shortcutListSchema } from "../lib/shortcut-list";

export type ShortcutList = z.infer<typeof shortcutListSchema>;
export type ShortcutCommand = ShortcutList["commands"][number];
export type ShortcutFilter = "assigned" | "changed" | "conflicts" | "all";

export interface ShortcutTemplate {
  name: string;
  overrides: Record<string, string[]>;
}

export interface ShortcutEntry {
  command: ShortcutCommand;
  label: string;
  group: string;
  menu?: string;
  template: readonly string[];
  changed: boolean;
  conflicts: readonly string[];
}

export interface ShortcutGroup {
  title: string;
  entries: ShortcutEntry[];
}

export interface ShortcutOwner {
  entry: ShortcutEntry;
  remaining: string[];
}

export interface ShortcutAssignment {
  entry: ShortcutEntry;
  keys: readonly string[];
  released?: readonly ShortcutOwner[];
}

export interface ShortcutPresetSettingProps {
  list: ShortcutList;
  busy: boolean;
  onSelect: (name: string) => void;
  onImport: (file: File | undefined) => void;
  onExport: () => void;
  onDelete: () => void;
}

export interface ShortcutListSettingProps {
  entries: readonly ShortcutEntry[];
  onAssign: (assignment: ShortcutAssignment) => void;
  owners: ShortcutRowProps["owners"];
  children: ReactNode;
}

export interface ShortcutRowProps {
  entry: ShortcutEntry;
  onAssign: (assignment: ShortcutAssignment) => void;
  owners: (entry: ShortcutEntry, keys: string) => ShortcutOwner[];
}

export interface PendingShortcut {
  keys: string[];
  added: string;
  owners: ShortcutOwner[];
}

export interface ShortcutRecorderOptions {
  recording: boolean;
  onRecorded: (keys: string) => void;
  onProblem: (problem: string) => void;
  onCancel: () => void;
}

export interface ShortcutKeyButtonProps extends ShortcutRecorderOptions {
  label: string;
  keys: string;
  onStart: () => void;
}
