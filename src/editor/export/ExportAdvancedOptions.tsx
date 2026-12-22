import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import type { ExportAdvancedOptionsProps } from "./types/export";

export function ExportAdvancedOptions({
  options,
  onChange,
  disabled,
}: ExportAdvancedOptionsProps) {
  const select = (
    key:
      | "timeSpan"
      | "resolution"
      | "quality"
      | "audio"
      | "sampleRate"
      | "audioChannels"
      | "proresProfile",
    label: string,
    entries: [string, string][],
  ) => (
    <label className="studio-field">
      <GlossaryTerm>{label}</GlossaryTerm>
      <StudioSelect
        aria-label={label}
        value={options[key]}
        disabled={disabled}
        options={entries.map(([value, text]) => ({ value, label: text }))}
        onValueChange={(value) => onChange({ ...options, [key]: value })}
      />
    </label>
  );
  return (
    <div className="studio-fields">
      {select("timeSpan", "Zeitbereich", [
        ["comp", "Gesamte Komposition"],
        ["workArea", "Arbeitsbereich"],
        ["custom", "Eigener Bereich"],
      ])}
      {select("resolution", "Auflösung", [
        ["full", "Original · volle Auflösung"],
        ["half", "½ · halbe Auflösung"],
        ["quarter", "¼ · Vorschau"],
      ])}
      {options.timeSpan === "custom" && (
        <>
          <label className="studio-field">
            Start (s)
            <Input
              aria-label="Export Start"
              type="number"
              min="0"
              step="any"
              value={options.start}
              disabled={disabled}
              onChange={(event) =>
                onChange({ ...options, start: event.target.value })
              }
            />
          </label>
          <label className="studio-field">
            Ende (s)
            <Input
              aria-label="Export Ende"
              type="number"
              min="0"
              step="any"
              value={options.end}
              disabled={disabled}
              onChange={(event) =>
                onChange({ ...options, end: event.target.value })
              }
            />
          </label>
        </>
      )}
      <label className="studio-field">
        <GlossaryTerm>Bildrate (fps)</GlossaryTerm>
        <Input
          aria-label="Export Bildrate"
          type="number"
          min="1"
          max="240"
          step="any"
          placeholder="Wie Komposition"
          value={options.frameRate}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...options, frameRate: event.target.value })
          }
        />
      </label>
      <label className="studio-field">
        <GlossaryTerm>Video-Bitrate (kbit/s)</GlossaryTerm>
        <Input
          aria-label="Video-Bitrate"
          type="number"
          min="50"
          max="500000"
          value={options.bitrate}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...options, bitrate: event.target.value })
          }
        />
      </label>
      {select("quality", "Renderqualität", [
        ["best", "Beste Qualität"],
        ["draft", "Entwurf · schneller"],
      ])}
      {select("proresProfile", "ProRes-Profil", [
        ["proxy", "Proxy"],
        ["lt", "LT"],
        ["standard", "422"],
        ["hq", "422 HQ"],
      ])}
      {select("audio", "Audio", [
        ["auto", "Wenn vorhanden"],
        ["on", "Immer einschließen"],
        ["off", "Ohne Audio"],
      ])}
      {select("sampleRate", "Abtastrate", [
        ["48000", "48 kHz"],
        ["44100", "44,1 kHz"],
        ["96000", "96 kHz"],
      ])}
      {select("audioChannels", "Audiokanäle", [
        ["stereo", "Stereo"],
        ["mono", "Mono"],
      ])}
      <div className="export-toggles">
        <Button
          variant={options.transparency ? "default" : "outline"}
          type="button"
          aria-pressed={options.transparency}
          disabled={disabled}
          onClick={() =>
            onChange({ ...options, transparency: !options.transparency })
          }
        >
          <span><GlossaryTerm id="alpha">Transparenz</GlossaryTerm> {options.transparency ? "an" : "aus"}</span>
        </Button>
        <Button
          variant={options.motionBlur ? "default" : "outline"}
          type="button"
          aria-pressed={options.motionBlur}
          disabled={disabled}
          onClick={() =>
            onChange({ ...options, motionBlur: !options.motionBlur })
          }
        >
          <span><GlossaryTerm>Bewegungsunschärfe</GlossaryTerm> {options.motionBlur ? "an" : "aus"}</span>
        </Button>
      </div>
      <p className="studio-note">
        Transparenz: ProRes 4444, WebM und geeignete Bildsequenzen. MP4 bleibt
        ohne Alpha. Bitrate gilt für MP4; ProRes verwendet das Profil.
      </p>
    </div>
  );
}
