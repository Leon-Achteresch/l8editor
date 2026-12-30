import { openGlossary } from "@/components/glossary/lib/open-glossary-event";
import { toast } from "@/lib/toast";
import { maskTakesDelete } from "../../viewer/mask/lib/mask-delete";
import { startProject } from "../../lib/start-project";
import { asksForName, unsupportedFrontendCommand, worksInEditor } from "../../lib/frontend-command-support";
import { opensInterface } from "../../tools/lib/editor-tools";
import type { ShortcutChord } from "../types/shortcut-chord";
import { shortcutScopeActive, shortcutScopePriority } from "../lib/shortcut-scope";
import { useHotkeys } from "@tanstack/react-hotkeys";
import type { UseHotkeyDefinition } from "@tanstack/react-hotkeys";
import { acceptsShortcutInInput, editorOwnsKeyboard, selectedClipFocused, toReactHotkey } from "../lib/shortcuts";
import type { EditorShortcutsOptions } from "../types/shortcuts";
import { isTauri } from "@tauri-apps/api/core";
import { isFileDialogCommand } from "@/features/desktop/lib/file-dialogs";
import { matchesPaletteShortcut } from "@/components/motion/lib/palette-shortcut";
import { useMemo } from "react";
import type { EngineCommand } from "../../types/editor";
import { reachableShortcut } from "../lib/keyboard-layout";
import { useKeyboardLayout } from "./use-keyboard-layout";
import { useShortcutsReady } from "./use-shortcuts-ready";
import { useWaitingShortcuts } from "./use-waiting-shortcuts";
import { useEditorVisible } from "../../hooks/use-editor-visible";

const TOOL_KEYS = { C: "cutTool", V: "selectTool", H: "handTool", "Shift+Q": "shapeTool", "Mod+T": "textTool", "Shift+/": "fit" };
const EDITOR_ACTIONS: Record<string, { command: string; params: Record<string, unknown>; selection?: true }> = {
  "editor.workAreaIn": { command: "comp.workArea", params: { set: "begin" } },
  "editor.workAreaOut": { command: "comp.workArea", params: { set: "end" } },
  "editor.moveInToTime": { command: "layer.timing", params: { op: "moveInToTime" }, selection: true },
  "editor.moveOutToTime": { command: "layer.timing", params: { op: "moveOutToTime" }, selection: true },
  "editor.trimIn": { command: "layer.timing", params: { op: "trimInToTime" }, selection: true },
  "editor.trimOut": { command: "layer.timing", params: { op: "trimOutToTime" }, selection: true },
  "prop.setExpression": { command: "prop.setExpression", params: { enabled: true }, selection: true },
};
const PROPERTY_KEYS = { A: "anchor", P: "position", S: "scale", R: "rotation", T: "opacity", U: "animated", E: "effects" };

const REVEAL_PREFIX = "editor.reveal.";
const TOOLS_WHILE_BUSY = new Set(["editor.cutTool", "editor.selectTool"]);

function availableWhileBusy(command: string) {
  return command === "playback.toggle" || command.startsWith("time.") || TOOLS_WHILE_BUSY.has(command);
}

function requiresKeyRelease(command: string) {
  return !/^(time\.|layer.move)/.test(command);
}

export function useEditorShortcuts({ snapshot, commands, bindings: table, busy, playing = false, running, execute, onPlayback, onRequest, onReveal }: EditorShortcutsOptions) {
  const layout = useKeyboardLayout();
  const bindings = useMemo(() => table.map((binding) => ({ ...binding, keys: binding.keys.map((key) => reachableShortcut(key, layout)) })), [table, layout]);
  const customTools = bindings.some((binding) => binding.command.startsWith("editor."));
  const commandIndex = useMemo(() => {
    const index = new Map<string, EngineCommand>();
    for (const command of commands) if (!index.has(command.id)) index.set(command.id, command);
    return index;
  }, [commands]);
  const visible = useEditorVisible();
  const enabled = Boolean(snapshot) && !busy;
  const dispatch = (binding: (typeof bindings)[number], key: string, source?: "palette" | KeyboardEvent, repeated = false) => {
    const working = Boolean(running?.get());
    const mustWait = (busy || working) && (!availableWhileBusy(binding.command)
      || (binding.command === "playback.toggle" ? working && !playing : waiting.any()));
    if (!visible || !snapshot || (mustWait && source === "palette")) return;
    if (source !== "palette" && (!editorOwnsKeyboard(binding.command) || !shortcutScopeActive(binding.scope))) return;
    if (source && source !== "palette") {
      const focusNavigation = source.key === "Tab" && !source.altKey && !source.metaKey && !source.ctrlKey;
      if (source.defaultPrevented || focusNavigation || matchesPaletteShortcut(source, "shift+p")) return;
      source.preventDefault();
      source.stopPropagation();
      if (source.repeat && requiresKeyRelease(binding.command)) return;
    }
    if (mustWait) { if (!repeated) waiting.add({ binding, key }); return; }
    if (binding.command === "help.docs") { openGlossary(); return; }
    if (unsupportedFrontendCommand(binding.command)) { toast.info("Dieser Befehl ist noch nicht verfügbar."); return; }
    if (binding.command === "playback.toggle") {
      onPlayback(key.includes("Num") ? (key.includes("Shift") ? "shiftNumpad0" : key.includes("Alt") ? "altNumpad0" : "numpad0") : key.includes("Shift") ? "shiftSpacebar" : "spacebar");
      return;
    }
    if (binding.command === "comp.new" || binding.command === "renderQueue.export") { if (commandIndex.get(binding.command)?.enabled) onRequest(binding); return; }
    if (binding.command.startsWith(REVEAL_PREFIX)) {
      if (snapshot.project.selectedLayers.length) onReveal(binding.command.slice(REVEAL_PREFIX.length));
      return;
    }
    if (binding.command in EDITOR_ACTIONS) {
      const { command: target, params, selection } = EDITOR_ACTIONS[binding.command];
      if (snapshot.comp && (!selection || snapshot.project.selectedLayers.length)) void execute(target, params);
      return;
    }
    if (binding.command.startsWith("editor.")) { if (snapshot.comp || binding.command === "editor.toggleSnapping") onRequest(binding); return; }
    const command = commandIndex.get(binding.command);
    if (!command?.enabled) return;
    if (binding.command === "edit.clear" && source !== "palette" && maskTakesDelete(snapshot)) return;
    if (binding.command === "file.newProject") { void startProject(execute); return; }
    if (opensInterface(binding.command)) { onRequest(binding); return; }
    if (binding.command === "anim.reveal" && (binding.params?.kind ?? "keyframes") === "keyframes") { onReveal("animated"); return; }
    if ((binding.command === "effect.apply" && binding.params?.effect !== undefined) || (binding.command === "anim.applyBuiltinPreset" && binding.params?.preset !== undefined)) { void execute(binding.command, binding.params); return; }
    if (isTauri() && isFileDialogCommand(binding.command)) { void execute(binding.command, binding.params ?? {}); return; }
    if (binding.command.startsWith("view.") || binding.command.startsWith("app.") || asksForName(command.params) || ["file.open", "file.import", "file.saveAs", "layer.rename", "comp.settings", "effect.apply", "anim.applyBuiltinPreset", "time.set", "renderQueue.setOutput", "comp.saveFrameAs"].includes(binding.command) || (binding.command === "file.save" && !snapshot?.project.path)) {
      onRequest(binding);
      return;
    }
    void execute(binding.command, binding.params ?? {});
  };
  const waiting = useWaitingShortcuts({ busy, playing, running, onReady: ({ binding, key }) => dispatch(binding, key) });
  const chords = useMemo(() => {
    const groups = new Map<string, ShortcutChord>();
    const backspaceAssigned = bindings.some((binding) => binding.keys.some((key) => /^Backspace$/i.test(key)));
    for (const binding of [...bindings].sort((a, b) => Number(worksInEditor(b.command)) - Number(worksInEditor(a.command)))) {
      // The native menu owns quit and its unsaved-project guard.
      if (isTauri() && binding.command === "app.quit") continue;
      if (!binding.command.startsWith("editor.") && !commandIndex.get(binding.command)?.enabled) continue;
      const bindingKeys = binding.command === "edit.clear" && binding.keys.includes("Delete") && !backspaceAssigned
        ? [...binding.keys, "Backspace"] : binding.keys;
      for (const key of bindingKeys) {
        if ((binding.command === "help.docs" && key === "F1") || /^(Shift\+)?Tab$/i.test(key) || /^(Cmd|Ctrl|Control|Mod)\+Shift\+P$/i.test(key)) continue;
        const hotkey = toReactHotkey(key);
        const identity = (key.startsWith("Physical+") ? "physical:" : "") + JSON.stringify(hotkey);
        const existing = groups.get(identity);
        if (existing) existing.bindings.push(binding);
        else groups.set(identity, { key, hotkey, bindings: [binding] });
      }
    }
    return [...groups.values()];
  }, [bindings, commandIndex]);
  const bindingFor = (chord: ShortcutChord) => chord.bindings.find((binding) => shortcutScopePriority(binding.scope) === 1)
    ?? chord.bindings.find((binding) => shortcutScopePriority(binding.scope) === 0);
  const fallbacks = [
    ...["Shift+Space", "[Numpad0]", "Shift+[Numpad0]", "Alt+[Numpad0]"].map((key, index) => ({ hotkey: toReactHotkey(key), callback: () => { if (editorOwnsKeyboard("playback.toggle")) onPlayback(["shiftSpacebar", "numpad0", "shiftNumpad0", "altNumpad0"][index]); }, options: { enabled: Boolean(snapshot?.comp), requireReset: true } })),
    ...(customTools ? [] : Object.entries(PROPERTY_KEYS)).map(([key, filter]) => ({ hotkey: toReactHotkey(key), callback: () => { if (editorOwnsKeyboard()) onReveal(filter); }, options: { enabled: enabled && Boolean(snapshot?.project.selectedLayers.length) } })),
    ...Object.entries(PROPERTY_KEYS).filter(([, filter]) => !["animated", "effects"].includes(filter)).map(([key, prop]) => ({ hotkey: toReactHotkey(`Alt+Shift+${key}`), callback: () => { if (editorOwnsKeyboard() && !running?.get()) void execute("keys.toggleTransform", { prop }); }, options: { enabled: enabled && Boolean(snapshot?.project.selectedLayers.length) } })),
    ...(customTools ? [] : Object.entries(TOOL_KEYS)).map(([key, action]) => ({ hotkey: toReactHotkey(key), callback: () => { if (editorOwnsKeyboard()) onRequest({ key: action, command: `editor.${action}`, label: action, scope: "Composition", keys: [key] }); }, options: { enabled: (enabled || action === "cutTool" || action === "selectTool") && Boolean(snapshot?.comp) } })),
    { hotkey: toReactHotkey("F"), callback: () => { if (editorOwnsKeyboard() && shortcutScopeActive("Composition")) onRequest({ key: "fit", command: "editor.fit", label: "Einpassen", scope: "Composition", keys: ["F"] }); }, options: { enabled: enabled && Boolean(snapshot?.comp) } },
    { hotkey: toReactHotkey("Escape"), callback: () => { if (editorOwnsKeyboard("playback.toggle")) { onPlayback("stop"); onRequest({ key: "cancelCut", command: "editor.cancelCut", label: "Schnitt beenden", scope: "Application", keys: ["Escape"] }); } }, options: { enabled: true } },
  ];
  const identity = (hotkey: ReturnType<typeof toReactHotkey>) => JSON.stringify(hotkey);
  const fallbackByHotkey = new Map(fallbacks.map((item) => [identity(item.hotkey), item] as const).reverse());
  const chordHotkeys = new Set(chords.filter(chord => !chord.key.startsWith("Physical+")).map(chord => identity(chord.hotkey)));
  const hotkeys: UseHotkeyDefinition[] = [
    ...chords.map((chord) => {
      const binding = bindingFor(chord);
      const ignoreInputs = !chord.bindings.some(item => acceptsShortcutInInput(item.command));
      if (chord.key.startsWith("Physical+")) {
        // The body receives bubbling events before document-level logical shortcuts.
        // Consume the key only if its physical binding owns the focused panel.
        return { hotkey: chord.hotkey, callback: (event: KeyboardEvent) => {
          const active = bindingFor(chord);
          if (active) dispatch(active, chord.key, event, event.repeat);
        }, options: { target: globalThis.document?.body, enabled: Boolean(snapshot), ignoreInputs,
          preventDefault: false, stopPropagation: false, requireReset: false } };
      }
      const fallback = fallbackByHotkey.get(identity(chord.hotkey));
      return { hotkey: chord.hotkey, callback: (event: KeyboardEvent) => {
        const active = bindingFor(chord);
        if (active && !(unsupportedFrontendCommand(active.command) && fallback?.options.enabled)) dispatch(active, chord.key, undefined, event.repeat);
        else if (fallback?.options.enabled) fallback.callback();
      }, options: { enabled: Boolean(snapshot && binding) || fallback?.options.enabled,
        ignoreInputs, requireReset: requiresKeyRelease(binding?.command ?? ""), meta: { name: binding?.label ?? "Editor" } } };
    }),
    ...chords.filter((chord) => /(^|\+)Space$/.test(chord.key)).map((chord) => ({ hotkey: chord.hotkey, callback: (event: KeyboardEvent) => {
      const active = bindingFor(chord);
      if (active && selectedClipFocused()) dispatch(active, chord.key, event, event.repeat);
    }, options: { target: globalThis.document?.body, enabled: Boolean(snapshot), ignoreInputs: false,
      preventDefault: false, stopPropagation: false, requireReset: false } })),
    ...fallbacks.filter((fallback) => !chordHotkeys.has(identity(fallback.hotkey))),
  ];
  const ready = useShortcutsReady(snapshot !== null);
  useHotkeys(!ready ? [] : hotkeys.map((hotkey) => ({ ...hotkey, options: { ...hotkey.options, enabled: visible && (hotkey.options?.enabled ?? true) } })), { preventDefault: true, ignoreInputs: true });
  return (binding: (typeof bindings)[number]) => dispatch(binding, binding.keys[0] ?? "", "palette");
}
