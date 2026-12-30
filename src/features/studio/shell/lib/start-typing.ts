import type { KeyboardEvent } from "react";

const FIELD = "input, textarea, select, [contenteditable=true]";
const CLOSED_SELECT = "[role=combobox]:not(input, textarea)";
const CONVERSATION = ".studio-conversation-pane";
const COMPOSER = ".studio-composer textarea";

function writesText({ key, ctrlKey, metaKey, altKey, nativeEvent }: KeyboardEvent) {
  const chord = (ctrlKey || metaKey || altKey) && !nativeEvent.getModifierState("AltGraph");
  return !nativeEvent.isComposing && key.length === 1 && key !== " " && !chord;
}

function focusComposer() {
  document.querySelector<HTMLElement>(COMPOSER)?.focus();
}

export function startTyping(event: KeyboardEvent) {
  const { target, currentTarget, defaultPrevented } = event;
  if (defaultPrevented || !writesText(event)) return;
  if (!(target instanceof Element) || !currentTarget.contains(target) || target.closest(FIELD)) return;
  focusComposer();
}

export function keepSelectValue(event: KeyboardEvent) {
  const { target } = event;
  if (!(target instanceof Element) || !target.closest(CLOSED_SELECT) || !writesText(event)) return;
  event.stopPropagation();
  if (target.closest(CONVERSATION)) focusComposer();
}
