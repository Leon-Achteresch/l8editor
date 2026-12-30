import type { KeyboardEvent } from "react";

const FIELD = "input, textarea, select, [contenteditable=true]";
const COMPOSER = ".studio-composer textarea";

export function startTyping({ key, ctrlKey, metaKey, altKey, target, currentTarget, defaultPrevented, nativeEvent }: KeyboardEvent) {
  const chord = (ctrlKey || metaKey || altKey) && !nativeEvent.getModifierState("AltGraph");
  if (defaultPrevented || nativeEvent.isComposing || key.length !== 1 || key === " " || chord) return;
  if (!(target instanceof Element) || !currentTarget.contains(target) || target.closest(FIELD)) return;
  document.querySelector<HTMLElement>(COMPOSER)?.focus();
}
