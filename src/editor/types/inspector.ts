import type { CommandPanelProps } from "./editor";
import type { PropertyPanelProps } from "./properties";
import type { INSPECTOR_TABS } from "../lib/inspector-tabs";

export type InspectorTab = typeof INSPECTOR_TABS[number];

export type InspectorProps = PropertyPanelProps & CommandPanelProps & {
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  result: unknown;
};
