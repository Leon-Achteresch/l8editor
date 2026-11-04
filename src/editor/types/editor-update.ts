import type { EditorState } from "./editor";
import type { EditorPixels } from "./frame";

export interface EditorUpdate {
  state: EditorState;
  pixels?: EditorPixels;
  frameMissing?: boolean;
}
