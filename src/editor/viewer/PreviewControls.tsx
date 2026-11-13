import { Pause, Play, Settings2, SkipBack, SkipForward, StepBack, StepForward } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PreviewPanel } from "./PreviewPanel";
import { PlaybackTime } from "../playback/PlaybackTime";
import type { PreviewControlsProps } from "./types/preview-controls";
import "./preview-controls.css";

export function PreviewControls(props: PreviewControlsProps) {
  const { comp, busy, playing, surface, execute, onPlayback, clock, time } = props;
  return <div className="preview-controls" role="toolbar" aria-label="Wiedergabe und Vorschau">
    <div className="preview-navigation">
      <IconButton size="icon-xs" icon={<SkipBack size={13} />} title="Erster Frame" tooltip="Zum Anfang der Komposition" disabled={!comp || busy} onClick={() => { void execute("time.start"); }} />
      <IconButton size="icon-xs" icon={<StepBack size={13} />} title="Vorheriger Frame" tooltip="Einen Frame zurück" disabled={!comp || busy} onClick={() => { void execute("time.previousFrame"); }} />
      <IconButton size="icon-xs" icon={playing ? <Pause size={13} /> : <Play size={13} />} title={playing ? "Vorschau anhalten" : "Vorschau wiedergeben"} tooltip="Leertaste" disabled={!comp || (busy && !playing)} onClick={onPlayback} />
      <IconButton size="icon-xs" icon={<StepForward size={13} />} title="Nächster Frame" tooltip="Einen Frame weiter" disabled={!comp || busy} onClick={() => { void execute("time.nextFrame"); }} />
      <IconButton size="icon-xs" icon={<SkipForward size={13} />} title="Letzter Frame" tooltip="Zum Ende der Komposition" disabled={!comp || busy} onClick={() => { void execute("time.end"); }} />
    </div>
    <PlaybackTime time={time} clock={clock} frameRate={comp?.frameRate ?? 30} />
    {surface.preparing && <span className="preview-controls-status" role="status">{Math.round(surface.progress * 100)} % vorbereitet</span>}
    <Popover>
      <PopoverTrigger asChild><IconButton size="icon-xs" icon={<Settings2 size={14} />} title="Vorschauoptionen" tooltip="Bereich, Auflösung und Wiederholung" /></PopoverTrigger>
      <PopoverContent align="end" side="top" sideOffset={8} className="preview-options-popover" data-density="compact" aria-label="Vorschauoptionen">
        <PreviewPanel {...props} />
      </PopoverContent>
    </Popover>
  </div>;
}
