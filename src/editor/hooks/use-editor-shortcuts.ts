import { useHotkeys } from "@tanstack/react-hotkeys";
import { editorOwnsKeyboard, toReactHotkey } from "../lib/shortcuts";
import type { EditorShortcutsOptions } from "../types/shortcuts";
import { isTauri } from "@tauri-apps/api/core";
import { isFileDialogCommand } from "@/features/desktop/lib/file-dialogs";
import { useMemo } from "react";
import type { EngineCommand } from "../types/editor";

const PROPERTY_KEYS = { A: "anchor", P: "position", S: "scale", R: "rotation", T: "opacity", U: "animated", E: "effects" };

export function useEditorShortcuts({ snapshot, commands, bindings, busy, execute, onPlayback, onRequest, onReveal }: EditorShortcutsOptions) {
  const commandIndex = useMemo(() => {
    const index = new Map<string, EngineCommand>();
    for (const command of commands) if (!index.has(command.id)) index.set(command.id, command);
    return index;
  }, [commands]);
  const enabled = Boolean(snapshot) && !busy;
  const dispatch = (binding: (typeof bindings)[number], key: string, fromPalette = false) => {
    if (!fromPalette && !editorOwnsKeyboard()) return;
    if (binding.command === "playback.toggle") {
      onPlayback(key.includes("Num") ? (key.includes("Shift") ? "shiftNumpad0" : key.includes("Alt") ? "altNumpad0" : "numpad0") : key.includes("Shift") ? "shiftSpacebar" : "spacebar");
      return;
    }
    if (binding.command === "comp.new") { onRequest(binding); return; }
    if (binding.command.startsWith("editor.")) { onRequest(binding); return; }
    const command = commandIndex.get(binding.command);
    if (!command?.enabled) return;
    if (isTauri() && isFileDialogCommand(binding.command)) { void execute(binding.command, binding.params ?? {}); return; }
    if (binding.command.startsWith("view.") || binding.command.startsWith("app.") || /\bname[,}]|\bpath[,}]|\bpaths[,}]/.test(command.params) || ["file.open", "file.import", "file.saveAs", "layer.rename", "comp.settings", "time.set"].includes(binding.command) || (binding.command === "file.save" && !snapshot?.project.path)) {
      onRequest(binding);
      return;
    }
    void execute(binding.command, binding.params ?? {});
  };
  // One registration per chord avoids dispatching two conflicting commands for one key.
  const chords = useMemo(() => {
    const keys = new Set<string>();
    const cutAssigned = bindings.some((binding) => binding.keys.some((key) => /^(Physical\+)?C$/i.test(key)));
    const backspaceAssigned = bindings.some((binding) => binding.keys.some((key) => /^Backspace$/i.test(key)));
    return bindings.flatMap((binding) => {
      const cutKeys = binding.command === "edit.splitLayer" && !cutAssigned ? [...binding.keys, "C"] : binding.keys;
      const bindingKeys = binding.command === "edit.clear" && binding.keys.includes("Delete") && !backspaceAssigned
        ? [...cutKeys, "Backspace"] : cutKeys;
      return bindingKeys.flatMap((key) => {
        if (/^(Cmd|Ctrl|Control|Mod)\+Shift\+P$/i.test(key) || keys.has(key) || !commandIndex.get(binding.command)?.enabled) return [];
        keys.add(key);
        return [{ binding, key, hotkey: toReactHotkey(key) }];
      });
    });
  }, [bindings, commandIndex]);
  useHotkeys([
    ...chords.map(({ binding, key, hotkey }) => ({ hotkey, callback: () => dispatch(binding, key), options: { enabled: enabled || binding.command === "playback.toggle", requireReset: !/^(time\.|layer.move)/.test(binding.command), meta: { name: binding.label } } })),
    ...["Shift+Space", "[Numpad0]", "Shift+[Numpad0]", "Alt+[Numpad0]"].map((key, index) => ({ hotkey: toReactHotkey(key), callback: () => { if (editorOwnsKeyboard()) onPlayback(["shiftSpacebar", "numpad0", "shiftNumpad0", "altNumpad0"][index]); }, options: { enabled: Boolean(snapshot?.comp), requireReset: true } })),
    ...Object.entries(PROPERTY_KEYS).map(([key, filter]) => ({ hotkey: toReactHotkey(key), callback: () => { if (editorOwnsKeyboard()) onReveal(filter); }, options: { enabled: enabled && Boolean(snapshot?.project.selectedLayers.length) } })),
    ...Object.entries(PROPERTY_KEYS).filter(([, filter]) => !["animated", "effects"].includes(filter)).map(([key, prop]) => ({ hotkey: toReactHotkey(`Alt+Shift+${key}`), callback: () => { if (editorOwnsKeyboard()) void execute("keys.toggleTransform", { prop }); }, options: { enabled: enabled && Boolean(snapshot?.project.selectedLayers.length) } })),
    ...Object.entries({ V: "selectTool", H: "handTool", Q: "shapeTool", "Mod+T": "textTool", "Shift+/": "fit" }).map(([key, action]) => ({ hotkey: toReactHotkey(key), callback: () => { if (editorOwnsKeyboard()) onRequest({ key: action, command: `editor.${action}`, label: action, scope: "Composition", keys: [key] }); }, options: { enabled: enabled && Boolean(snapshot?.comp) } })),
    { hotkey: "Escape", callback: () => onPlayback("stop"), options: { enabled: true } },
  ], { preventDefault: true, ignoreInputs: true });
  return (binding: (typeof bindings)[number]) => dispatch(binding, binding.keys[0] ?? "", true);
}
