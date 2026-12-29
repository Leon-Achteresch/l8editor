import { useEffect, useRef } from "react";

const MODAL = "[data-slot=dialog-content],[data-slot=alert-dialog-content],[role=menu],[role=listbox]";
const SWITCH_KEY = "F6";

export function useGuideLayer(target: HTMLElement | null) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = layer.current;
    if (!node) return;
    const keepOpen = (event: Event) => { if (document.querySelector(MODAL)) event.stopPropagation(); };
    node.addEventListener("pointerdown", keepOpen);
    node.addEventListener("focusin", keepOpen);
    return () => {
      node.removeEventListener("pointerdown", keepOpen);
      node.removeEventListener("focusin", keepOpen);
    };
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== SWITCH_KEY) return;
      event.preventDefault();
      event.stopPropagation();
      const node = layer.current;
      const inside = node?.contains(document.activeElement);
      const field = target?.matches("button,input,textarea,[tabindex]") ? target : target?.querySelector<HTMLElement>("input,textarea,button,[tabindex]");
      const next = inside ? field : node?.querySelector<HTMLElement>("[data-guide-focus]");
      if (!inside && document.activeElement instanceof HTMLElement) document.activeElement.blur();
      next?.focus();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [target]);
  return layer;
}
