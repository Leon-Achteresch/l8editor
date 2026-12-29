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
  evaluated?: unknown;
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
  layers?: readonly { id: number; name: string; start?: number; stretch?: number; trackMatte?: { layer: number; kind: string } | null }[];
}

export interface PropertyReveal {
  uid: number;
  run: number;
}

export interface PropertyGroupProps {
  expanded?: boolean;
  reveal?: PropertyReveal | null;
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
  reveal?: PropertyReveal | null;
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
