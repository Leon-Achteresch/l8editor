import type { PropertyGroup } from "@/editor/inspector/types/properties";
import type { Snapshot } from "@/editor/types/editor";
import type { Guide, GuideAnchor, GuideDraft } from "./guide";

export type StepMark = "open" | "done" | "skipped" | "helped";
export type GuideStatus = "running" | "finished" | "stopped";
export type GuideNotice = "undone" | "project";

export interface GuideWorld {
  epoch: number;
  comp: Snapshot["comp"];
  comps: number[];
  time: number;
  selected: number[];
  tree: PropertyGroup | null;
  playing: boolean;
  exporting: boolean;
  opened: GuideAnchor | null;
}

export type GuideSource = Guide | ((world: GuideWorld) => GuideDraft);

export interface GuideRequest {
  id: string;
  source: GuideSource;
}

export interface StepOrigin {
  time: number;
  text: string | null;
  value: number[] | null;
}

export interface GuideRun {
  id: string;
  guide: Guide;
  rebuild: ((world: GuideWorld) => GuideDraft) | null;
  index: number;
  marks: StepMark[];
  layer: number | null;
  layers: (number | null)[];
  known: number[];
  created: Record<number, number>;
  origins: Record<number, StepOrigin>;
  epoch: number;
  comp: { id: number; name: string } | null;
  review: boolean;
  helping: boolean;
  status: GuideStatus;
  notice: GuideNotice | null;
}

export type LayerRef = Pick<GuideRun, "layer">;
export type GoalContext = Pick<GuideRun, "layer" | "known"> & { origin: StepOrigin | null };

export interface GuideState {
  world: GuideWorld | null;
  request: GuideRequest | null;
  run: GuideRun | null;
  outcomes: Record<string, string>;
  askForHelp: ((question: string) => void) | null;
  offerHelp: (ask: ((question: string) => void) | null) => void;
  start: (source: GuideSource, id: string) => void;
  observe: (world: GuideWorld) => void;
  back: () => void;
  skip: () => void;
  help: (helping: boolean) => void;
  stop: () => void;
  close: () => void;
}
