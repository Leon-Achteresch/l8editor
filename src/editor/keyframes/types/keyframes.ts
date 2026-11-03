import type { PropertyContext, PropertyKey, PropertyValue } from "../../types/properties";

export interface KeyframeEntry {
  key: PropertyKey;
  time: number;
}

export interface KeyframeControlsProps {
  property: PropertyValue;
  context: PropertyContext;
  entries: KeyframeEntry[];
}
