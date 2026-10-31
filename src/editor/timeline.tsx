import { MotionInput } from "@/components/interaction/MotionInput";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionButton } from "@/components/interaction/MotionButton";
import { useState } from "react";
import type { TimelineProps } from "./types/timeline";

export function Timeline({ comp, time, selectedLayers, busy, execute }: TimelineProps) {
  const { reveal } = useMotionFeedback();
  const [draft, setDraft] = useState<number | null>(null);
  const maxTime = comp ? Math.max(0, comp.duration - 1 / comp.frameRate) : 0;
  const position = Math.min(maxTime, draft ?? time);
  return <m.section {...reveal} className="timeline" aria-label="Timeline"><div className="timeline-heading"><h2>{comp?.name ?? "Timeline"}<span>{comp?.layers.length ?? 0} Ebenen</span></h2><output aria-label="Timeline-Zeit">{position.toFixed(3)} s</output></div>
    <label>Zeitposition<MotionInput aria-label="Zeitposition" type="range" min={0} max={maxTime} step={1 / (comp?.frameRate || 30)} disabled={busy || !comp} value={position}
      onChange={(event) => setDraft(Number(event.target.value))}
      onBlur={() => setDraft(null)}
      onPointerUp={(event) => { void execute("time.set", { time: Number(event.currentTarget.value) }); setDraft(null); }}
      onKeyUp={(event) => { if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) { void execute("time.set", { time: Number(event.currentTarget.value) }); setDraft(null); } }} />
    </label>

    {comp && <div className="timeline-ruler" aria-hidden="true">{[0, 1, 2, 3, 4].map((tick) => <span key={tick}>{(comp.duration * tick / 4).toFixed(1)} s</span>)}</div>}
    <div className="timeline-columns" aria-hidden="true"><span>Typ</span><span>Ebenenname</span><span>Arbeitsbereich</span></div>
    <div className="timeline-layers">{comp?.layers.map((layer) => <MotionButton key={layer.id} data-layer-type={layer.type} aria-pressed={selectedLayers.includes(layer.id)} disabled={busy} onClick={() => { void execute("layer.select", { layers: [layer.id] }); }}>
      <span>{layer.type}</span><strong>{layer.name}</strong><div className="track"><i style={{ left: `${100 * layer.in / comp.duration}%`, width: `${100 * (layer.out - layer.in) / comp.duration}%` }} /><b className="timeline-playhead" style={{ left: `${100 * time / comp.duration}%` }} /></div>
    </MotionButton>)}</div>
    {!comp?.layers.length && <p className="timeline-empty">Deine Ebenen erscheinen hier.</p>}
  </m.section>;
}
