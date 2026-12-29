export interface StudioProjectItem {
  id: number;
  name: string;
  type: string;
  duration?: number;
  size?: [number, number];
}

export interface StudioComposition {
  duration: number;
  layers: { id: number; name: string }[];
}

export type StudioCompositions = ReadonlyMap<number, StudioComposition>;
