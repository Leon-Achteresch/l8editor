import type { LibraryKind } from "../types/effect-library";

export const LIBRARY_FOCUS_EVENT = "l8:library-focus";

export function focusEffectLibrary(kind: LibraryKind) {
  window.dispatchEvent(new CustomEvent(LIBRARY_FOCUS_EVENT, { detail: kind }));
}
