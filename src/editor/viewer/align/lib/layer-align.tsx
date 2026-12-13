import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical,
  AlignHorizontalDistributeCenter, AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter,
} from "lucide-react";
import type { AlignAction, AlignTarget } from "../types/layer-align";

const ICON_SIZE = 15;

export const MIN_ALIGN_TO_SELECTION = 2;
export const MIN_DISTRIBUTE = 3;

export const ALIGN_TARGETS: { value: AlignTarget; label: string }[] = [
  { value: "selection", label: "Auswahl" },
  { value: "composition", label: "Komposition" },
];

export const ALIGN_ACTIONS: AlignAction[] = [
  { edge: "left", title: "Links ausrichten", icon: <AlignStartVertical size={ICON_SIZE} /> },
  { edge: "hcenter", title: "Horizontal zentrieren", icon: <AlignCenterVertical size={ICON_SIZE} /> },
  { edge: "right", title: "Rechts ausrichten", icon: <AlignEndVertical size={ICON_SIZE} /> },
  { edge: "top", title: "Oben ausrichten", icon: <AlignStartHorizontal size={ICON_SIZE} /> },
  { edge: "vcenter", title: "Vertikal zentrieren", icon: <AlignCenterHorizontal size={ICON_SIZE} /> },
  { edge: "bottom", title: "Unten ausrichten", icon: <AlignEndHorizontal size={ICON_SIZE} /> },
];

export const DISTRIBUTE_ACTIONS: AlignAction[] = [
  { edge: "hcenter", title: "Horizontal verteilen", icon: <AlignHorizontalDistributeCenter size={ICON_SIZE} /> },
  { edge: "vcenter", title: "Vertikal verteilen", icon: <AlignVerticalDistributeCenter size={ICON_SIZE} /> },
];
