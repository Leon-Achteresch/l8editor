import type { KeyboardEvent } from "react";

const TEXT_CHORDS = /^[acvx]$/i;
const FUNCTION_KEY = /^F\d+$/;

export function containKeys(event: KeyboardEvent) {
  const chord = event.ctrlKey || event.metaKey;
  const forApp = chord ? !TEXT_CHORDS.test(event.key) || event.shiftKey || event.altKey : event.altKey || FUNCTION_KEY.test(event.key);
  if (!forApp) event.stopPropagation();
}
