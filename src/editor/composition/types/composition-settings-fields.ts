import type { CompositionSettingsDraft } from "./composition-settings";

export interface CompositionSettingsFieldsProps {
  draft: CompositionSettingsDraft;
  busy: boolean;
  format: string;
  autoFocus?: boolean;
  change: (field: keyof CompositionSettingsDraft, value: string) => void;
  changeFormat: (value: string) => void;
}
