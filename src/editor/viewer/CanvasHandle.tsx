import { RotateCw, Square } from "lucide-react";
import { memo } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import type { CanvasHandleProps } from "./types/canvas";

const CORNERS = ["oben links", "oben rechts", "unten rechts", "unten links"];

export const CanvasHandle = memo(function CanvasHandle({ corner, busy, onTransform }: CanvasHandleProps) {
  return corner === null
    ? <IconButton className="canvas-handle canvas-rotate" icon={<RotateCw className="size-3" />} title="Drehen" tooltip="Ziehen: um den Ankerpunkt drehen. Umschalt: in 15°-Schritten." disabled={busy} tabIndex={-1} aria-hidden
      onPointerDown={(event) => onTransform(event, "rotate")} />
    : <IconButton className={`canvas-handle canvas-handle-${corner}`} icon={<Square className="size-2.5" />} title={`Skalieren ${CORNERS[corner]}`} tooltip="Ziehen: um den Ankerpunkt skalieren. Umschalt: Seitenverhältnis beibehalten." disabled={busy} tabIndex={-1} aria-hidden
      onPointerDown={(event) => onTransform(event, "scale")} />;
});
