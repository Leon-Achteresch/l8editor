import { useId } from "react";
import { Button } from "@/components/ui/button";
import { SelectionIndicator } from "@/components/motion/selection-indicator";
import { Monitor, Moon, Sun } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";
import type { AppearanceSettingsProps } from "./types/appearance-settings";

const THEMES = [
  { value: "light", label: "Hell", icon: Sun },
  { value: "dark", label: "Dunkel", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function AppearanceSettings({ label = "Erscheinungsbild", layout = "compact" }: AppearanceSettingsProps) {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const indicatorId = useId();
  return <div className="appearance-options" role="group" aria-label={label} data-studio-control="segmented" data-layout={layout}>
    {THEMES.map(({ value, label: name, icon: Icon }) => <Button variant="ghost" key={value} type="button" aria-pressed={theme === value} onClick={() => setTheme(value)}>
      {theme === value && <SelectionIndicator layoutId={indicatorId} />}
      {layout === "previews" && <span className="appearance-preview" data-theme={value} aria-hidden="true"><span /><span /><span /></span>}
      <span className="appearance-option-label"><Icon size={13} strokeWidth={1.75} aria-hidden="true" />{name}</span>
    </Button>)}
  </div>;
}
