import type { ReactNode } from "react";
import type { EffectcraftIconKind } from "../types/effectcraft-icon";

export const EFFECTCRAFT_ICONS: Record<EffectcraftIconKind, ReactNode> = {
  eye: <><path d="m1.5 8 2.5-3L8 3.8 12 5l2.5 3-2.5 3-4 1.2L4 11Z" /><circle cx="8" cy="8" r="2.2" fill="currentColor" stroke="none" /></>,
  speaker: <><path d="M2 6h3.5v4H2ZM5 6l4-3.5v11L5 10Z" fill="currentColor" stroke="none" /><path d="M10.93 5.7a3 3 0 0 1 0 4.6m1.6-6.51a5.5 5.5 0 0 1 0 8.42" /></>,
  solo: <><circle cx="8" cy="8" r="4.5" /><circle cx="8" cy="8" r="2.4" fill="currentColor" stroke="none" /></>,
  lock: <><path d="M3.5 7h9v7h-9ZM5 7a3 3 0 0 1 6 0" /><circle cx="8" cy="10.5" r="1" fill="currentColor" stroke="none" /></>,
  shy: <><circle cx="8" cy="8" r="5.8" /><circle cx="6" cy="7" r=".8" fill="currentColor" stroke="none" /><circle cx="10" cy="7" r=".8" fill="currentColor" stroke="none" /><path d="M10.25 9.8a2.6 2.6 0 0 1-4.5 0" /></>,
  collapse: <><circle cx="8" cy="8" r="2.8" /><path d="M12.3 8h2m-2.05 3.05 1.42 1.42M8 12.3v2m-3.05-3.25-1.42 1.42M3.7 8h-2m3.25-3.05L3.53 3.53M8 3.7v-2m3.05 3.25 1.42-1.42" /></>,
  quality: <path d="m4 2.5 8 11" />,
  fx: <path d="M7 3H5.6l-1 1.2V13M3 7h4m1.5 0 4.5 6m0-6-4.5 6" />,
  frameBlend: <path d="M2 4h7v7H2ZM7 5h7v7H7Z" />,
  motionBlur: <><circle cx="10.5" cy="8" r="3.5" /><circle cx="7" cy="8" r="3.5" /><circle cx="4" cy="8" r="3" /></>,
  adjustment: <><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5v11l-2.8-.8-2-2.1L2.5 8l.7-2.6 2-2.1Z" fill="currentColor" stroke="none" /></>,
  threeD: <path d="m8 2 5.5 3v6L8 14l-5.5-3V5Zm-5.5 3L8 8l5.5-3M8 8v6" />,
  stopwatch: <><circle cx="8" cy="9" r="5.2" /><path d="M8 9V5.8M6.5 2h3M8 2v1.8" /></>,
  pickWhip: <><path d="M13.5 8a5.5 5.5 0 1 1-2.75-4.763m-.452 6.691a3 3 0 1 1 .52-2.954" /><circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" /></>,
};
