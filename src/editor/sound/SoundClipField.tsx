import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { SoundClipFieldProps } from "./types/sound";

export function SoundClipField({ label, clips, value, disabled, onChange }: SoundClipFieldProps) {
  return <label className="studio-field">{label}
    <StudioSelect aria-label={label} value={clips.length ? value : ""} disabled={disabled || !clips.length} onValueChange={(id) => onChange(Number(id))}
      options={clips.length ? clips.map((clip) => ({ value: clip.id, label: clip.name })) : [{ value: "", label: "Kein Clip mit Ton" }]} />
  </label>;
}
