import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";

export interface CompositionSettingsPanelProps {
  comp: Snapshot["comp"];
  busy: boolean;
  execute: ExecuteCommand;
}

export interface CompositionSettingsFormProps extends Omit<CompositionSettingsPanelProps, "comp"> {
  comp: NonNullable<Snapshot["comp"]>;
}

export interface CompositionSettingsDraft {
  name: string;
  width: string;
  height: string;
  frameRate: string;
  duration: string;
}
