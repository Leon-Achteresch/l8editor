import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { AiProfileSelectProps } from "./types/ai-profile-select";

export function AiProfileSelect({ profiles, value, disabled, onChange }: AiProfileSelectProps) {
  const options = profiles.filter((profile) => profile.ready || profile.id === "anthropic" || profile.id === value)
    .map((profile) => ({ value: profile.id, label: profile.label }));
  if (!options.length) return null;
  return <StudioSelect aria-label="Anbieter" options={options} value={value} disabled={disabled}
    onValueChange={(next) => { const profile = profiles.find((entry) => entry.id === next); if (profile) onChange(profile.id); }} />;
}
