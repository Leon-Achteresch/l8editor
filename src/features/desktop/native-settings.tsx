import { Check } from "lucide-react";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { useDesktopInfo } from "./hooks/use-desktop-info";

const FEATURES = ["Dateidialoge & Drag-and-drop", "Fensterzustand speichern", "Schutz ungespeicherter Projekte"] as const;

export function NativeSettings() {
  const { data: info } = useDesktopInfo();
  if (!info) return null;
  return <SettingsGroup id="desktop-features-title" title="Desktop">
    {FEATURES.map((feature) => <SettingsRow key={feature} title={feature} control={<span className="settings-feature-state"><Check size={13} aria-hidden="true" />Aktiv</span>} />)}
  </SettingsGroup>;
}
