import { useState } from "react";
import { Mic, Square } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RecorderMeter } from "./RecorderMeter";
import { useElapsed } from "./hooks/use-elapsed";
import { useRecorder } from "./hooks/use-recorder";
import type { RecordingPopoverProps } from "./types/recording";
import "./recording.css";

export function RecordingPopover({ open, onOpenChange, comp, time, busy, playing, preparing, clock, execute, onPlayback }: RecordingPopoverProps) {
  const [playAlong, setPlayAlong] = useState(true);
  const recorder = useRecorder({ comp, time, playAlong, playing, rolling: playing && !preparing, clock, execute, onPlay: () => { if (!playing) onPlayback("spacebar"); }, onStop: () => onPlayback("stop") });
  const recording = recorder.phase === "recording";
  const cueing = recorder.phase === "cueing";
  const active = recorder.phase !== "idle";
  const elapsed = useElapsed(recorder.startedAt, recording);
  return <Popover open={open} onOpenChange={(next) => { if (next || !active) onOpenChange(next); }}>
    <PopoverTrigger asChild><IconButton icon={<Mic size={13} />} title="Ton aufnehmen" tooltip="Eigene Stimme ab dem Abspielkopf aufnehmen" disabled={comp === null || (busy && !active)} data-recording={recording} /></PopoverTrigger>
    <PopoverContent align="end" side="top" sideOffset={8} className="recording-popover" aria-label="Ton aufnehmen">
      <div className="recording-heading"><strong>Ton aufnehmen</strong>{recording && <span role="timer" aria-label="Aufnahmezeit">{elapsed}</span>}{cueing && <span role="status">Video wird vorbereitet …</span>}</div>
      {recorder.stream ? <RecorderMeter stream={recorder.stream} /> : <p className="studio-note">{recorder.phase === "asking" ? "Bitte den Zugriff auf das Mikrofon erlauben." : recorder.phase === "saving" ? "Aufnahme wird eingefügt …" : "Die Aufnahme landet ab dem Abspielkopf in der Timeline."}</p>}
      <label className="studio-confirm"><Checkbox checked={playAlong} disabled={active} onCheckedChange={(checked) => setPlayAlong(checked === true)} />Video dabei abspielen</label>
      {recorder.error && <p role="alert" className="studio-error">{recorder.error}</p>}
      <div className="studio-actions">
        {recording || cueing ? <>
          <Button size="sm" disabled={cueing} onClick={recorder.stop}><Square size={12} aria-hidden="true" />Fertig</Button>
          <Button size="sm" variant="ghost" onClick={recorder.cancel}>Verwerfen</Button>
        </> : <Button size="sm" disabled={active || busy || comp === null} onClick={() => void recorder.start()}><Mic size={13} aria-hidden="true" />Aufnehmen</Button>}
      </div>
    </PopoverContent>
  </Popover>;
}
