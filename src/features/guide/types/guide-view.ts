import type { ReactNode } from "react";
import type { ExecuteCommand } from "@/editor/inspector/types/properties";
import type { Snapshot } from "@/editor/types/editor";
import type { GuideHop, GuideRect } from "./guide-route";
import type { GuideRun, GuideWorld } from "./guide-run";

export interface GuideHostProps {
  snapshot: Snapshot | null;
  playing: boolean;
  execute: ExecuteCommand;
}

export interface GuideOverlayProps {
  run: GuideRun;
  world: GuideWorld;
}

export interface GuideMarkerProps {
  hop: GuideHop;
  rect: GuideRect;
}

export interface GuideCoachProps extends GuideOverlayProps {
  hop: GuideHop | null;
  target: GuideRect | null;
}

export interface GuideFinishedProps {
  run: GuideRun;
  target: GuideRect | null;
}

export interface GuideCardFrameProps {
  title: string;
  heading: string;
  target: GuideRect | null;
  onClose: () => void;
  closeTitle: string;
  children: ReactNode;
}
