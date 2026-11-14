import type { PropertyContext, PropertyKey, PropertyValue } from "../../inspector/types/properties";

export interface KeyframeEntry {
  key: PropertyKey;
  time: number;
}

export interface KeyframeControlsProps {
  property: PropertyValue;
  context: PropertyContext;
  entries: KeyframeEntry[];
}
