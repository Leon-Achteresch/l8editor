import type { LibraryCollection, LibraryKind } from "../types/effect-library";

export const EMPTY_LIBRARY: Record<LibraryCollection, string> = {
  all: "Nichts Passendes gefunden.",
  favorites: "Noch keine passenden Favoriten.",
  recent: "Noch nichts Passendes angewendet.",
};

export function libraryHint(kind: LibraryKind, hasLayers: boolean) {
  if (!hasLayers) return "Wähle eine Ebene oder ziehe einen Eintrag darauf.";
  return kind === "effect" ? "Doppelklick wendet an. Oder auf eine Ebene ziehen." : "Klick wendet an. Oder auf eine Ebene ziehen.";
}
