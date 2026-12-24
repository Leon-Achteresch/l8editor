import { useMemo } from "react";
import { KeyframeOverview } from "./KeyframeOverview";
import { KeyframeEditor } from "./KeyframeEditor";
import { KEYFRAME_MARKER_LIMIT, orderedKeyframes } from "./lib/keyframe-navigation";
import { timelinePercent } from "../timeline/lib/timeline-scale";
import "./keyframes.css";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { KeyframeMarker } from "./KeyframeMarker";
import { keyCompTime } from "../inspector/lib/key-time";
import { keyClickParams, isKeySelected } from "../inspector/lib/properties";
import type { KeyframeStripProps } from "../inspector/types/properties";

export function KeyframeStrip({ property, context }: KeyframeStripProps) {
  const entries=useMemo(()=>orderedKeyframes(property.keys,{start:context.start,stretch:context.stretch}),[property.keys,context.start,context.stretch]);
  if (!property.keys.length) return null;
  return <div className="keyframe-strip">
    {entries.length>KEYFRAME_MARKER_LIMIT?<KeyframeOverview property={property} context={context} entries={entries}/>:<div className="keyframe-track" aria-label={`${property.name} Keyframes`}>
      {property.keys.map((key) => {
        const time = keyCompTime(key.time, context);
        const outside = time < 0 || time >= context.duration;
        return <KeyframeMarker key={key.time} property={property.name} time={time} duration={context.duration} incoming={key.in} outgoing={key.out} selected={isKeySelected(property, context, key.time)} disabled={context.busy || outside}
          tooltip={`${time.toFixed(3)} s · ${key.in} / ${key.out}${outside ? " · außerhalb der Komposition" : " · Doppelklick: hinspringen · Umschalt-Klick: Mehrfachauswahl"}`}
          onSelect={(toggle) => { void context.execute("keys.select", keyClickParams(property, context, key.time, toggle)); }}
          onJump={() => { void context.execute("time.set", { comp: context.comp, time }); }} />;
      })}
      <i className="keyframe-playhead" style={{ left: `${timelinePercent(context.time, context.duration)}%` }} />
    </div>}
    <MotionDisclosure className="keyframe-disclosure" lazy disabled={context.busy} title={`${property.keys.length} ${property.keys.length === 1 ? "Keyframe" : "Keyframes"} bearbeiten`}>
      <KeyframeEditor property={property} context={context} entries={entries}/>
    </MotionDisclosure>
  </div>;
}
