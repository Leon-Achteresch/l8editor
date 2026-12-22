import { useEffect, useEffectEvent, useRef } from "react";
import { recordedShortcut } from "@/editor/shortcuts/lib/recorded-shortcut";
import { usesMacKeyboard } from "@/editor/shortcuts/lib/shortcuts";
import type { ShortcutRecorderOptions } from "../types/shortcut-table";

export function useShortcutRecorder({ recording, onRecorded, onProblem, onCancel }: ShortcutRecorderOptions) {
  const button = useRef<HTMLButtonElement>(null);
  const press = useEffectEvent((event: KeyboardEvent) => {
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (event.key === "Tab" && plain) { onCancel(); return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.key === "Escape" && plain && !event.shiftKey) { onCancel(); return; }
    const recorded = recordedShortcut(event, usesMacKeyboard());
    if (!recorded) return;
    if ("problem" in recorded) onProblem(recorded.problem);
    else onRecorded(recorded.keys);
  });
  useEffect(() => {
    if (!recording) return;
    button.current?.focus();
    const listen = (event: KeyboardEvent) => press(event);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, [recording]);
  return button;
}
