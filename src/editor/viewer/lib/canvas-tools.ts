import { Circle, Crosshair, Rotate3d, Hand, MousePointer2, Square, Type } from "lucide-react";
import type { CanvasToolDefinition } from "../types/canvas-tool-definition";

export const CANVAS_TOOLS: readonly CanvasToolDefinition[] = [
  { value: "select", title: "Auswählen", icon: MousePointer2, shortcut: "V" },
  { value: "hand", title: "Hand", icon: Hand, shortcut: "H" },
  { value: "text", title: "Text", icon: Type, shortcut: "Mod+T" },
  { value: "rect", title: "Rechteck", icon: Square, shortcut: "Shift+Q" },
  { value: "ellipse", title: "Ellipse", icon: Circle },
  { value: "camera", title: "Kamera bewegen", icon: Rotate3d },
  { value: "track", title: "Bewegung verfolgen", icon: Crosshair },
];
