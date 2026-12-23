import type { TransitionLibraryProps } from "../../transitions/types/transition-library";

export interface SelectedKey {
  layer: number;
  prop: number;
  time: number;
}

export interface PropertyKey {
  time: number;
  value: unknown;
  in: string;
  out: string;
}

export interface PropertyValue {
  path: string;
  uid: number;
  name: string;
  type: string;
  value: unknown;
  document?: unknown;
  keys: PropertyKey[];
  expression?: string;
  options?: { value: number; label: string }[];
}

export interface PropertyGroup {
  path: string;
  uid: number;
  name: string;
  children: PropertyNode[];
}

export type PropertyNode = PropertyValue | PropertyGroup;
export type ExecuteCommand = (command: string, params?: Record<string, unknown>) => Promise<boolean>;

export interface PropertyContext {
  projectGeneration?: number;
  revision?: number;
  layerName?: string;
  comp: number;
  layer: number;
  time: number;
  frameRate: number;
  duration: number;
  start: number;
  stretch: number;
  busy: boolean;
  locked?: boolean;
  refreshing?: boolean;
  execute: ExecuteCommand;
  selectedKeys?: SelectedKey[];
  selectedLayerCount?: number;
}

export interface PropertyGroupProps {
  expanded?: boolean;
  group: PropertyGroup;
  context: PropertyContext;
}

export interface PropertyFieldProps {
  property: PropertyValue;
  context: PropertyContext;
}

export type KeyframeStripProps = PropertyFieldProps;

export interface PropertyPanelProps {
  revealPath?: string;
  expanded?: boolean;
  tree: PropertyGroup | null;
  context: PropertyContext | null;
  name?: string;
}

export interface NumericVectorProps {
  name: string;
  value: number[];
  resetKey?: string;
  busy: boolean;
  onChange: (draft: string) => void;
}

export interface EffectsPanelProps {
  active?: boolean;
  context: PropertyContext | null;
  tree?: PropertyGroup | null;
  timeline?: Omit<TransitionLibraryProps, "active">;
  onShowProperties?: () => void;
}
