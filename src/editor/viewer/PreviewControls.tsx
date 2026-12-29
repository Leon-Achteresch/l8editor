import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { Pause, Play, Settings2, SkipBack, SkipForward, StepBack, StepForward } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PreviewPanel } from "./PreviewPanel";
import { PlaybackTime } from "../playback/PlaybackTime";
import type { PreviewControlsProps } from "./types/preview-controls";
import "./preview-controls.css";

export function PreviewControls(props: PreviewControlsProps) {
  const { comp, busy, playing, execute, onPlayback, clock, time, pinnedAway, recording } = props;
  return <div className="preview-controls" role="toolbar" aria-label={pinnedAway ? "Zeit der bearbeiteten Komposition" : "Wiedergabe und Vorschau"}>
    <div className="preview-navigation">
      <IconButton {...guideAnchor("preview.start")} icon={<SkipBack size={13} />} title="Erster Frame" tooltip="Zum Anfang der Komposition" disabled={!comp || busy} onClick={() => { void execute("time.start"); }} />
      <IconButton icon={<StepBack size={13} />} term="frame" title="Vorheriger Frame" tooltip="Einen Frame zurück" disabled={!comp || busy} onClick={() => { void execute("time.previousFrame"); }} />
      <IconButton {...guideAnchor("preview.play")} icon={playing ? <Pause size={13} /> : <Play size={13} />} title={playing ? "Vorschau anhalten" : "Vorschau wiedergeben"} tooltip={pinnedAway ? "Zum Abspielen die Vorschau lösen" : "Leertaste"} disabled={!comp || pinnedAway || (busy && !playing)} onClick={onPlayback} />
      <IconButton icon={<StepForward size={13} />} term="frame" title="Nächster Frame" tooltip="Einen Frame weiter" disabled={!comp || busy} onClick={() => { void execute("time.nextFrame"); }} />
      <IconButton {...guideAnchor("preview.end")} icon={<SkipForward size={13} />} title="Letzter Frame" tooltip="Zum Ende der Komposition" disabled={!comp || busy} onClick={() => { void execute("time.end"); }} />
    </div>
    <PlaybackTime time={time} clock={clock} frameRate={comp?.frameRate ?? 30} />
    {recording}
    <Popover>
      <PopoverTrigger asChild><IconButton icon={<Settings2 size={14} />} title="Vorschauoptionen" tooltip="Bereich, Auflösung und Wiederholung" /></PopoverTrigger>
      <PopoverContent align="end" side="top" sideOffset={8} className="preview-options-popover" aria-label="Vorschauoptionen">
        <PreviewPanel {...props} />
      </PopoverContent>
    </Popover>
  </div>;
}
