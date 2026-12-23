import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, AudioLines, Blend, Droplets, Focus, Moon, Sun } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { TransitionDirection, TransitionKind } from "../types/transitions";

const ARROWS: Record<TransitionDirection, LucideIcon> = { right: ArrowRight, left: ArrowLeft, up: ArrowUp, down: ArrowDown };
const ICONS: Partial<Record<TransitionKind, LucideIcon>> = { dissolve: Blend, dipBlack: Moon, dipWhite: Sun, zoom: Focus, blur: Droplets };

export function transitionIcon(kind: TransitionKind | undefined, direction: TransitionDirection = "right"): LucideIcon {
  if (!kind) return AudioLines;
  return ICONS[kind] ?? ARROWS[direction];
}
