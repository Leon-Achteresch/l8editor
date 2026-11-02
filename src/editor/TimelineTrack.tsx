import { cutTime } from "./timeline/lib/cut-time";
import { Button } from "@/components/ui/button";
import type { TimelineTrackProps } from "./types/timeline-track";

export function TimelineTrack({ track, label, clips, duration, busy, selectedLayers, execute, cutMode, onCut, frameRate, onDropClip }: TimelineTrackProps) {
  return <section className="timeline-track" data-track-kind={track.kind} aria-label={`${label} ${track.name}`}>
    <div className="timeline-track-header"><span>{label}</span><strong title={track.name}>{track.name}</strong></div>
    <div className="timeline-track-clips" onDragOver={(event) => {
      if (!busy && event.dataTransfer.types.includes("application/x-l8-clip")) event.preventDefault();
    }} onDrop={(event) => {
      event.preventDefault();
      if (busy) return;
      const layer = Number(event.dataTransfer.getData("application/x-l8-clip"));
      const offset = Number(event.dataTransfer.getData("application/x-l8-offset"));
      const rect = event.currentTarget.getBoundingClientRect();
      if (!Number.isSafeInteger(layer) || layer <= 0 || !Number.isFinite(offset)) return;
      onDropClip(layer, track.id, Math.max(0, (event.clientX - rect.left) / rect.width * duration - offset));
    }}>
      {clips.map((clip) => <Button className="timeline-track-clip" key={clip.id} data-clip-type={clip.type} aria-label={clip.name} title={clip.name} aria-pressed={selectedLayers.includes(clip.id)} disabled={busy || clip.switches?.locked} draggable={!busy && !cutMode}
        style={{ left: `${Math.max(0, clip.in) / duration * 100}%`, width: `${Math.max(0, Math.min(duration, clip.out) - Math.max(0, clip.in)) / duration * 100}%` }}
        onDragStart={(event) => {
          const row = event.currentTarget.parentElement;
          if (!row) { event.preventDefault(); return; }
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("application/x-l8-clip", String(clip.id));
          event.dataTransfer.setData("application/x-l8-offset", String((event.clientX - event.currentTarget.getBoundingClientRect().left) / row.getBoundingClientRect().width * duration));
        }}
        onClick={(event) => {
          if (cutMode) {
            const rect = event.currentTarget.parentElement?.getBoundingClientRect();
            if (rect && event.detail > 0) {
              const at = cutTime(event.clientX, rect.left, rect.width, duration, frameRate);
              if (at !== null) onCut?.(clip.id, at);
            }
            return;
          }
          void execute("layer.select", { layers: [clip.id] }); }}>{clip.type === "Text" && <span aria-hidden="true" className="timeline-text-symbol">T</span>}{clip.name}</Button>)}
    </div>
  </section>;
}
