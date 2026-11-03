import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Diamond } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { keyCompTime, keyEditBatch, keySelectionBatch, isKeySelected } from "./lib/properties";
import type { KeyframeStripProps } from "./types/properties";

export function KeyframeStrip({ property, context }: KeyframeStripProps) {
  if (!property.keys.length) return null;
  return <div className="keyframe-strip">
    <div className="keyframe-track" aria-label={`${property.name} Keyframes`}>
      {property.keys.map((key) => {
        const time = keyCompTime(key.time, context);
        const outside = time < 0 || time >= context.duration;
        return <IconButton icon={<Diamond size={10} fill="currentColor" />} key={key.time} type="button" size="icon-xs" disabled={context.busy || outside}
          aria-pressed={isKeySelected(property, context, key.time)} title={`${property.name} Keyframe bei ${time.toFixed(3)} Sekunden`}
          tooltip={`${time.toFixed(3)} s · ${key.in} / ${key.out}${outside ? " · außerhalb der Komposition" : " · Shift-Klick: Mehrfachauswahl"}`}
          style={{ left: `${Math.min(100, Math.max(0, 100 * time / context.duration))}%` }}
          onClick={(event) => { void context.execute("engine.batch", keySelectionBatch(property, context, key.time, event.shiftKey || event.metaKey || event.ctrlKey)); }} />;
      })}
      <i className="keyframe-playhead" style={{ left: `${100 * context.time / context.duration}%` }} />
    </div>
    <MotionDisclosure disabled={context.busy} title={`${property.keys.length} Keyframes bearbeiten`}>
      {property.keys.map((key) => <div className="keyframe-row" key={key.time}>
        <span>{keyCompTime(key.time, context).toFixed(3)} s</span>
        <Button variant="secondary" type="button" disabled={context.busy} aria-label={`${property.name} Easy Ease bei ${keyCompTime(key.time, context).toFixed(3)} Sekunden`}
          onClick={() => { void context.execute("engine.batch", keyEditBatch(property, context, key.time, "keys.easyEase")); }}>Ease</Button>
        <Button variant="secondary" type="button" disabled={context.busy} aria-label={`${property.name} linear bei ${keyCompTime(key.time, context).toFixed(3)} Sekunden`}
          onClick={() => { void context.execute("engine.batch", keyEditBatch(property, context, key.time, "keys.interpolation", { interpolation: "linear" })); }}>Linear</Button>
        <Button variant="secondary" type="button" disabled={context.busy} aria-label={`${property.name} Keyframe bei ${keyCompTime(key.time, context).toFixed(3)} Sekunden löschen`}
          onClick={() => { void context.execute("engine.batch", keyEditBatch(property, context, key.time, "keys.delete")); }}>Löschen</Button>
      </div>)}
    </MotionDisclosure>
  </div>;
}
