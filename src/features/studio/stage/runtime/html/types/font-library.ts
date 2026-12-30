import type { Font } from "opentype.js";
import type { StageFont } from "../../../types/stage-messages";

export interface LoadedFont {
  source: StageFont;
  bytes: Uint8Array<ArrayBuffer>;
  font: Font;
  characters: Set<string>;
  css: string;
}

export interface FontLibrary {
  families: string[];
  outline: (name: string) => Promise<Font>;
  css: (markup: string) => Promise<string>;
}
