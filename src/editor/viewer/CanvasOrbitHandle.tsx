import { Rotate3d } from "lucide-react";
import { memo } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import type { CanvasOrbitHandleProps } from "./types/canvas";

export const CanvasOrbitHandle = memo(function CanvasOrbitHandle({ busy, onTransform }: CanvasOrbitHandleProps) {
  return <IconButton className="canvas-handle canvas-orbit" icon={<Rotate3d className="size-4" />} title="In 3D drehen" tooltip="Ziehen: kippen und schwenken. Umschalt: in 15°-Schritten." disabled={busy} tabIndex={-1} aria-hidden
    onPointerDown={(event) => onTransform(event, "orbit")} />;
});
