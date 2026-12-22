import { useMemo } from "react";
import { KeyframeOverview } from "./KeyframeOverview";
import { KeyframeEditor } from "./KeyframeEditor";
import { KEYFRAME_MARKER_LIMIT, orderedKeyframes } from "./lib/keyframe-navigation";
import { timelinePercent } from "../timeline/lib/timeline-scale";
import "./keyframes.css";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Diamond } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { keyCompTime, keySelectionBatch, isKeySelected } from "../inspector/lib/properties";
import type { KeyframeStripProps } from "../inspector/types/properties";

export function KeyframeStrip({ property, context }: KeyframeStripProps) {
  const entries=useMemo(()=>orderedKeyframes(property.keys,{start:context.start,stretch:context.stretch}),[property.keys,context.start,context.stretch]);
  if (!property.keys.length) return null;
  return <div className="keyframe-strip">
    {entries.length>KEYFRAME_MARKER_LIMIT?<KeyframeOverview property={property} context={context} entries={entries}/>:<div className="keyframe-track" aria-label={`${property.name} Keyframes`}>
      {property.keys.map((key) => {
        const time = keyCompTime(key.time, context);
        const outside = time < 0 || time >= context.duration;
        return <IconButton icon={<Diamond size={10} fill="currentColor" />} key={key.time} type="button" size="icon-xs" disabled={context.busy || outside}
          aria-pressed={isKeySelected(property, context, key.time)} title={`${property.name} Keyframe bei ${time.toFixed(3)} Sekunden`}
          tooltip={`${time.toFixed(3)} s · ${key.in} / ${key.out}${outside ? " · außerhalb der Komposition" : " · Shift-Klick: Mehrfachauswahl"}`}
          style={{ left: `${Math.min(100, Math.max(0, timelinePercent(time, context.duration)))}%` }}
          onClick={(event) => { void context.execute("engine.batch", keySelectionBatch(property, context, key.time, event.shiftKey || event.metaKey || event.ctrlKey)); }} />;
      })}
      <i className="keyframe-playhead" style={{ left: `${timelinePercent(context.time, context.duration)}%` }} />
    </div>}
    <MotionDisclosure className="keyframe-disclosure" lazy disabled={context.busy} title={`${property.keys.length} Keyframes bearbeiten`}>
      <KeyframeEditor property={property} context={context} entries={entries}/>
    </MotionDisclosure>
  </div>;
}
