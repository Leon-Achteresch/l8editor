import type { PropertyContext, PropertyGroup } from "../../types/properties";

export interface TimelinePropertyBranchProps {
  group: PropertyGroup;
  context: PropertyContext;
  depth: number;
  expanded?: boolean;
}
