import type { TextMatchCutSettings } from "./text-match-cut";

export interface MatchCutOptionsProps {
  settings: TextMatchCutSettings;
  disabled: boolean;
  onChange: <Key extends keyof TextMatchCutSettings>(key: Key, value: TextMatchCutSettings[Key]) => void;
}
