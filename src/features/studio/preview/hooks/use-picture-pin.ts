import { useLayoutEffect, useState } from "react";
import type { RefObject, SyntheticEvent } from "react";
import type { PicturePinOptions } from "../types/picture-pin";

const PICTURE_AREA = ".canvas-viewport";

export function usePicturePin(root: RefObject<HTMLElement | null>, { comp, shown, active, width, height, onPin }: PicturePinOptions) {
  const [stage, setStage] = useState<Element | null>(null);
  useLayoutEffect(() => { setStage(root.current?.querySelector(".canvas-stage") ?? null); }, [root, comp, shown]);
  const catchPress = (event: SyntheticEvent) => {
    if (!active || !stage || !(event.target instanceof Element) || !event.target.closest(PICTURE_AREA)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type !== "pointerdown" || !("clientX" in event.nativeEvent)) return;
    const { clientX, clientY } = event.nativeEvent as PointerEvent;
    const box = stage.getBoundingClientRect();
    const [x, y] = [(clientX - box.left) / box.width, (clientY - box.top) / box.height];
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onPin({ x: Math.round(x * width), y: Math.round(y * height) });
  };
  return { stage, handlers: { onPointerDownCapture: catchPress, onMouseDownCapture: catchPress, onClickCapture: catchPress, onDoubleClickCapture: catchPress } };
}
