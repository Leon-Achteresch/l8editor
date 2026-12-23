import type { ReactNode } from "react";
import type { PropertyPanelProps } from "./properties";
import type { INSPECTOR_TABS } from "../lib/inspector-tabs";

export type InspectorTab = typeof INSPECTOR_TABS[number];

export type InspectorProps = PropertyPanelProps & {
  composition: ReactNode;
  color?: ReactNode;
  source?: ReactNode;
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
};
