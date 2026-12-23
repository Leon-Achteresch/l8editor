import { ArrowDownToLine, ArrowUpRight, Clipboard, Copy, FilePlus2, FolderOpen, Import, Plus, Save, Settings2, Trash2, Redo2, Undo2, Scissors, Type, Square, Circle, Diamond, MessageSquareWarning, Search } from "lucide-react";
import { COMMAND_CATEGORIES } from "./command-categories";
import type { LucideIcon } from "lucide-react";

const COMMAND_ICONS: Record<string, LucideIcon> = {
  "file.newProject": FilePlus2, "file.open": FolderOpen, "file.openDemoProject": FolderOpen,
  "file.save": Save, "file.saveAs": ArrowDownToLine, "file.import": Import,
  "app.report": MessageSquareWarning,
  "edit.undo": Undo2, "edit.redo": Redo2, "edit.cut": Scissors, "edit.copy": Copy,
  "edit.paste": Clipboard, "edit.duplicate": Copy, "edit.clear": Trash2,
  "comp.new": Plus, "comp.settings": Settings2, "comp.close": Square, "renderQueue.add": ArrowUpRight,
  "layer.newText": Type, "layer.newSolid": Square, "layer.newShape": Circle,
  "keys.delete": Trash2, "keys.copy": Copy, "keys.paste": Clipboard, "keys.easyEase": Diamond,
};

export function commandIcon(id: string, group?: string): LucideIcon {
  return COMMAND_ICONS[id] ?? COMMAND_CATEGORIES.find((category) => category.label === group)?.icon ?? Search;
}
