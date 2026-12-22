import { Switch } from "@/components/ui/switch";
import { useUiStore } from "@/stores/ui-store";
import { SettingsRow } from "./settings-row";

export function ExplainTermsSetting() {
  const explainTerms = useUiStore((state) => state.explainTerms);
  const setExplainTerms = useUiStore((state) => state.setExplainTerms);
  return <SettingsRow title="Begriffe erklären" description="Erklärt Fachbegriffe beim Zeigen mit der Maus. F1 öffnet alle Begriffe."
    control={<Switch checked={explainTerms} aria-label="Begriffe erklären" onCheckedChange={setExplainTerms} />} />;
}
