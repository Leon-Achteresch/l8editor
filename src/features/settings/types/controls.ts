import type { ReactNode } from "react";
import type { StudioSelectOption } from "@/components/interaction/types/studio-select";
import type { SettingId, SettingsSectionId } from "./setting";
import type { EngineSettings, EngineSettingValues } from "./engine-settings";

export interface SettingRowProps {
  id: SettingId;
  description?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
}

interface SettingControlProps {
  id: SettingId;
  description?: ReactNode;
  disabled?: boolean;
  children?: ReactNode;
}

export interface SettingSwitchProps extends SettingControlProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export interface SettingSelectProps<T extends string | number> extends SettingControlProps {
  value: T;
  options: readonly (Omit<StudioSelectOption, "value"> & { value: T })[];
  onChange: (value: T) => void;
}

export interface SettingFontProps extends SettingControlProps {
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (family: string) => void;
}

export interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  emptyLabel?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export interface SettingNumberProps extends SettingControlProps, Omit<NumberFieldProps, "label"> {}

export interface SettingFolderProps extends SettingControlProps {
  value: string;
  fallback: string;
  onChange: (folder: string) => void;
}

export interface EngineSettingsGateProps {
  title: string;
  children: (engine: { settings: EngineSettings; change: (values: EngineSettingValues) => void }) => ReactNode;
}

export interface SettingsNavigationProps {
  section: SettingsSectionId | null;
  onSelect: () => void;
}

export interface SettingsSearchResultsProps {
  query: string;
  onSelect: () => void;
}

export interface SettingsPageProps {
  section: SettingsSectionId;
  setting?: string;
}

export interface SettingLengthProps {
  id: SettingId;
  fixed: boolean;
  seconds: number;
  onFixed: (fixed: boolean) => void;
  onSeconds: (seconds: number) => void;
}

export type ConsentTopic = "fonts" | "skills";

export interface ConsentSettingProps {
  topic: ConsentTopic;
}
