import { useEffect, useRef, useState } from "react";
import type { Point } from "../types/scene";

const CANVAS_PADDING = 16;

export function useCanvasLayout(width: number, height: number) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 640, height: 360 });
  const [zoom, setZoom] = useState<number | null>(null);
  const [pan, setPan] = useState<Point>([0, 0]);
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height) setSize({ width: rect.width, height: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const fit = Math.max(.01, Math.min((size.width - CANVAS_PADDING * 2) / width, (size.height - CANVAS_PADDING * 2) / height));
  const scale = zoom ?? fit;
  const layout = { width: width * scale, height: height * scale, scale,
    left: (size.width - width * scale) / 2 + pan[0], top: (size.height - height * scale) / 2 + pan[1] };
  const changeZoom = (factor: number | null) => {
    setZoom(factor === null ? null : Math.min(8, Math.max(.02, scale * factor)));
    if (factor === null) setPan([0, 0]);
  };
  return { viewportRef, layout, pan, setPan, changeZoom };
}
