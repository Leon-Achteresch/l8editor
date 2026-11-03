export interface TimelineViewState {
  layerZoom: number;
  tracksZoom: number;
  search: string;
  modes: boolean;
  hideShy: boolean;
  expanded: Record<string, boolean>;
}

export type TimelineViewStates = Map<number, Partial<TimelineViewState>>;

export interface TimelineViewSession {
  generation: number;
  states: TimelineViewStates;
}
