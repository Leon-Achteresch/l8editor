import { StudioSelect } from "@/components/interaction/StudioSelect";
import { MATCH_CUT_STYLES } from "./lib/text-match-cut-settings";
import type { MatchCutOptionsProps } from "./types/match-cut-options";

export function MatchCutOptions({ settings, disabled, onChange }: MatchCutOptionsProps) {
  return <div className="match-cut-options">
    <label className="match-cut-field">Stil<StudioSelect aria-label="Match-Cut-Stil" value={settings.style} disabled={disabled} options={MATCH_CUT_STYLES} onValueChange={(value) => { const style = MATCH_CUT_STYLES.find((item) => item.value === value); if (style) onChange("style", style.value); }} /></label>
    <label className="match-cut-field">Markierung<StudioSelect aria-label="Markierungsfarbe" value={settings.highlight} disabled={disabled} options={[{ value: "#f4d84a", label: "Gelb" }, { value: "#f0a075", label: "Apricot" }, { value: "#a9c9aa", label: "Salbei" }]} onValueChange={(value) => { if (value === "#f4d84a" || value === "#f0a075" || value === "#a9c9aa") onChange("highlight", value); }} /></label>
    <label className="match-cut-field">Dauer<StudioSelect aria-label="Match-Cut-Dauer" value={String(settings.duration)} disabled={disabled} options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: `${value} s` }))} onValueChange={(value) => onChange("duration", Number(value))} /></label>
    <label className="match-cut-field">Tempo<StudioSelect aria-label="Schnitte pro Sekunde" value={String(settings.cutsPerSecond)} disabled={disabled} options={[3, 4, 6, 8, 10, 12].map((value) => ({ value: String(value), label: `${value} Schnitte/s` }))} onValueChange={(value) => onChange("cutsPerSecond", Number(value))} /></label>
  </div>;
}
