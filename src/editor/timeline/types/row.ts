import type { TimelineCutTool } from "./cut-tool";
import type { useLayerBar } from "../hooks/use-layer-bar";
import type { CSSProperties, MouseEvent } from "react";
import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand, PropertyGroup, PropertyContext, PropertyNode, PropertyValue, SelectedKey } from "../../inspector/types/properties";
import type { TimelineProps } from "./timeline";
import type { StudioSelectOption } from "@/components/interaction/types/studio-select";

export type TimelineLayer = NonNullable<Snapshot["comp"]>["layers"][number];

export interface LayerTimelineProps extends TimelineProps {
  propertyTree?: PropertyGroup;
  revision?: number;
  propertyFilter?: string;
}

export interface TimelineLayerRowProps extends TimelineCutTool {
  layer: TimelineLayer;
  index: number;
  alternate: boolean;
  complete: boolean;
  parentLabel?: string;
  loadParents: (layer: number) => readonly StudioSelectOption[];
  selectedLayers: number[];
  expanded: boolean;
  modes: boolean;
  grouped?: boolean;
  duration: number;
  frameRate: number;
  busy: boolean;
  execute: ExecuteCommand;
  onSelect: (layer: number, event: MouseEvent<HTMLButtonElement>) => void;
  onExpand: (layer: number, open: boolean) => void;
}

export interface TimelineSwitchProps {
  layer: TimelineLayer;
  selectedLayers: number[];
  busy: boolean;
  execute: ExecuteCommand;
  extended?: boolean;
}

export interface TrimBounds {
  start: number;
  end: number;
}

export interface LayerBarOptions extends Pick<TimelineLayerBarProps, "layer" | "moving" | "duration" | "frameRate" | "busy" | "execute"> {
  bounds?: TrimBounds;
}

export interface TimelineTrimHandlesProps extends Omit<LayerBarOptions, "moving"> {
  drag: ReturnType<typeof useLayerBar>;
  className: string;
  guided?: boolean;
  handleStyle: (edge: "in" | "out") => CSSProperties;
}

export interface TimelineLayerBarProps extends TimelineCutTool {
  layer: TimelineLayer;
  moving?: number[];
  duration: number;
  frameRate: number;
  selected: boolean;
  busy: boolean;
  execute: ExecuteCommand;
}

export interface TimelinePropertiesProps {
  active?: boolean;
  layer: TimelineLayer;
  layers?: TimelineLayer[];
  comp: number;
  time: number;
  duration: number;
  frameRate: number;
  busy: boolean;
  revision: number;
  execute: ExecuteCommand;
  tree?: PropertyGroup;
  filter?: string;
  selectedKeys?: SelectedKey[];
}

export interface TimelinePropertyGroupProps {
  nodes: PropertyNode[];
  context: PropertyContext;
  depth: number;
  expanded?: boolean;
}

export interface TimelinePropertyRowProps {
  property: PropertyValue;
  context: PropertyContext;
  depth: number;
}

export interface TimelineRowStyle extends CSSProperties {
  "--layer-color": string;
}
