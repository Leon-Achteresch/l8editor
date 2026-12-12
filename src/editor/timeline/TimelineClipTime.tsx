import { Rewind, Snowflake } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Input } from "@/components/ui/input";
import { useClipTime } from "./hooks/use-clip-time";
import type { TimelineClipTimeProps } from "./types/clip-time";

export function TimelineClipTime(props: TimelineClipTimeProps) {
  const time = useClipTime(props);
  const message = time.validation ?? time.error;
  return <form noValidate className="timeline-clip-settings timeline-clip-time" aria-label="Clip-Tempo" onSubmit={(event) => {
    event.preventDefault();
    void time.applyTempo();
  }}>
    <label>Tempo<Input data-studio-control="field" aria-label="Tempo in Prozent" type="number" min={1} step={1}
      value={Number.isNaN(time.tempo) ? "" : time.tempo} readOnly={time.locked}
      onChange={(event) => time.setTempo(event.target.valueAsNumber)} onBlur={() => void time.applyTempo()}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        void time.applyTempo();
      }} /></label>
    <span>%</span>
    {time.preview !== null && <span role="status">→ {time.preview.toFixed(2)} s</span>}
    <IconButton icon={<Rewind size={14} />} title="Rückwärts" tooltip={time.reversed ? "Wieder vorwärts abspielen" : "Clip rückwärts abspielen"}
      size="icon-xs" variant={time.reversed ? "secondary" : "ghost"} aria-pressed={time.reversed} disabled={time.locked} onClick={() => void time.reverse()} />
    <IconButton icon={<Snowflake size={14} />} title="Standbild an der Zeitmarke"
      tooltip={time.hasSource ? "Bild an der Zeitmarke über den ganzen Clip halten" : "Nur für Video- und Kompositionsclips"}
      size="icon-xs" variant="ghost" disabled={time.locked || !time.hasSource} onClick={() => void time.freeze()} />
    {message && <span role="alert" title={message}>{message}</span>}
  </form>;
}
