import type { EditorPixels } from "../../types/frame";
import type { FakeWebGl } from "../drag/types/fake-webgl";

export interface PresentedFrame {
  image: EditorPixels;
  dragCanvasVisible: boolean;
}

export interface CanvasEnvironment {
  contexts: FakeWebGl[];
  presented: PresentedFrame[];
  nextFrame: () => void;
  resize: (width: number, height: number) => void;
}
