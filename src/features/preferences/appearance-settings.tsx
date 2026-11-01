import { Button } from "@/components/ui/button";
import { Monitor, Moon, Sun, Check } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";

const THEMES = [
  { value: "light", label: "Hell", icon: Sun },
  { value: "dark", label: "Dunkel", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function AppearanceSettings() {
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  return <div className="appearance-options" role="group" aria-label="Erscheinungsbild">
    {THEMES.map(({ value, label, icon: Icon }) => <Button variant="ghost" key={value} type="button" className="appearance-option" aria-pressed={theme === value} onClick={() => setTheme(value)}>
      <span className={`appearance-preview appearance-preview-${value}`} aria-hidden="true"><span /><span><i /><i /><i /></span></span>
      <span className="appearance-label"><Icon size={14} /><span>{label}</span>{theme === value && <Check size={13} />}</span>
    </Button>)}
  </div>;
}
