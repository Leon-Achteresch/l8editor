import type { LiveValue } from "../../playback/types/live-value";
import type { EditorFrame, EditorPixels } from "../../types/frame";

export interface CompositionFrameProps {
  frame: EditorFrame;
}

export interface CanvasFrameProps {
  frame: EditorFrame | null;
  preview: LiveValue<EditorPixels | null>;
  busy: boolean;
}
