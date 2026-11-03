import type { RefObject } from "react";
import type { LibraryKind } from "./effect-library";

export interface LibraryFocusOptions {
  input: RefObject<HTMLInputElement | null>;
  onFocus: (kind: LibraryKind) => void;
}
