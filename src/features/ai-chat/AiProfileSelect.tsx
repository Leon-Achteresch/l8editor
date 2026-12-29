import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { AiProfileSelectProps } from "./types/ai-profile-select";

export function AiProfileSelect({ profiles, value, disabled, onChange }: AiProfileSelectProps) {
  if (!profiles.length) return null;
  const options = profiles.map((profile) => ({ value: profile.id, label: profile.label }));
  return <StudioSelect aria-label="Anbieter" options={options} value={value ?? ""} disabled={disabled}
    onValueChange={(next) => { const profile = profiles.find((entry) => entry.id === next); if (profile) onChange(profile.id); }} />;
}
