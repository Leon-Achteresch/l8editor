import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { toast } from "@/lib/toast";
import { engineCall } from "@/editor/lib/engine";
import { refreshSavedEditorState } from "@/editor/lib/editor-draft-commit";
import { useKeyboardLayout } from "@/editor/shortcuts/hooks/use-keyboard-layout";
import { errorMessage } from "@/lib/error-message";
import { assignShortcuts, deletePreset, selectPreset } from "../lib/change-shortcuts";
import { shortcutEntries, shortcutOwners } from "../lib/shortcut-entries";
import { readShortcutFile } from "../lib/shortcut-file";
import { loadShortcuts, SHORTCUTS_KEY } from "../lib/shortcut-list";
import { presetLabel } from "../lib/shortcut-presets";
import type { ShortcutAssignment, ShortcutEntry } from "../types/shortcut-table";

export function useShortcuts() {
  const client = useQueryClient();
  const layout = useKeyboardLayout();
  const { data: list, error, refetch } = useQuery({ queryKey: SHORTCUTS_KEY, queryFn: loadShortcuts, enabled: isTauri(), retry: false, staleTime: 0 });
  const entries = useMemo(() => list ? shortcutEntries(list, layout) : [], [list, layout]);
  const { mutate, isPending: busy } = useMutation({
    mutationFn: (work: () => Promise<unknown>) => work(),
    onError: (cause) => { toast.error(errorMessage(cause, "Tastenkürzel konnten nicht geändert werden.")); },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: SHORTCUTS_KEY });
      await refreshSavedEditorState();
    },
  });
  const assign = (assignment: ShortcutAssignment) => { if (list && !busy) mutate(() => assignShortcuts(list, assignment)); };
  const owners = (entry: ShortcutEntry, keys: string) => shortcutOwners(entries, entry, keys, layout);
  const select = (name: string) => { if (list && !busy) mutate(() => selectPreset(name, list.presets)); };
  const remove = () => {
    if (!list || busy) return;
    mutate(async () => {
      const restore = await deletePreset(list.preset);
      toast.success(`Vorlage „${list.preset}“ gelöscht.`, { action: { label: "Rückgängig", onClick: () => mutate(restore) } });
    });
  };
  const importFile = (file: File | undefined) => {
    if (!file || busy) return;
    mutate(async () => {
      const preset = readShortcutFile(await file.text());
      await engineCall("shortcuts.import", { preset });
      toast.success("Tastenkürzel importiert.");
    });
  };
  const exportFile = async () => {
    if (!list) return;
    try {
      const path = await save({ title: "Tastenkürzel exportieren", defaultPath: "l8editor-tastenkuerzel.json", filters: [{ name: "Tastenkürzel", extensions: ["json"] }] });
      if (!path) return;
      const settings = await engineCall("shortcuts.export");
      await engineCall("l8.exportSettings", { path, settings });
      toast.success(`Vorlage „${presetLabel(list.preset)}“ exportiert.`);
    } catch (cause) { toast.error(errorMessage(cause, "Tastenkürzel konnten nicht exportiert werden.")); }
  };
  return { list, entries, error, retry: refetch, busy, assign, owners, select, remove, importFile, exportFile };
}
