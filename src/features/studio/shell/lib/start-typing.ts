import type { KeyboardEvent } from "react";
import { focusComposer } from "../../chat/lib/focus-composer";

const FIELD = "input, textarea, select, [contenteditable=true]";

export function startTyping({ key, ctrlKey, metaKey, altKey, target, currentTarget, defaultPrevented, nativeEvent }: KeyboardEvent) {
  const chord = (ctrlKey || metaKey || altKey) && !nativeEvent.getModifierState("AltGraph");
  if (defaultPrevented || nativeEvent.isComposing || key.length !== 1 || key === " " || chord) return;
  if (!(target instanceof Element) || !currentTarget.contains(target) || target.closest(FIELD)) return;
  focusComposer();
}
