import type { FontLibrary } from "./font-library";
import type { Markup } from "../types/html-surface";

export interface HtmlSurfaceOptions {
  label: string;
  width: number;
  height: number;
  markup: Markup;
  overlay: boolean;
  fonts: FontLibrary;
  embed: (markup: string) => Promise<string>;
}
