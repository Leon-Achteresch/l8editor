import type { PropertyContext, PropertyGroup } from "../../inspector/types/properties";

export interface TimelinePropertyBranchProps {
  group: PropertyGroup;
  context: PropertyContext;
  depth: number;
  expanded?: boolean;
}
