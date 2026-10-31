import { keyCompTime, keyEditBatch } from "./lib/properties";
import type { KeyframeStripProps } from "./types/properties";

export function KeyframeStrip({ property, context }: KeyframeStripProps) {
  if (!property.keys.length) return null;
  return <div className="keyframe-strip">
    <div className="keyframe-track" aria-label={`${property.name} Keyframes`}>
      {property.keys.map((key) => {
        const time = keyCompTime(key.time, context);
        const outside = time < 0 || time >= context.duration;
        return <button key={key.time} type="button" disabled={context.busy || outside}
          aria-label={`${property.name} Keyframe bei ${time.toFixed(3)} Sekunden`}
          title={`${time.toFixed(3)} s · ${key.in} / ${key.out}${outside ? " · außerhalb der Komposition" : ""}`}
          style={{ left: `${Math.min(100, Math.max(0, 100 * time / context.duration))}%` }}
          onClick={() => { void context.execute("time.set", { time, comp: context.comp }); }}>◆</button>;
      })}
      <i className="keyframe-playhead" style={{ left: `${100 * context.time / context.duration}%` }} />
    </div>
    <details><summary>{property.keys.length} Keyframes bearbeiten</summary>
      {property.keys.map((key) => <div className="keyframe-row" key={key.time}>
        <span>{keyCompTime(key.time, context).toFixed(3)} s</span>
        <button type="button" disabled={context.busy} aria-label={`${property.name} Easy Ease bei ${keyCompTime(key.time, context).toFixed(3)} Sekunden`}
          onClick={() => { void context.execute("engine.batch", keyEditBatch(property, context, key.time, "keys.easyEase")); }}>Ease</button>
        <button type="button" disabled={context.busy} aria-label={`${property.name} linear bei ${keyCompTime(key.time, context).toFixed(3)} Sekunden`}
          onClick={() => { void context.execute("engine.batch", keyEditBatch(property, context, key.time, "keys.interpolation", { interpolation: "linear" })); }}>Linear</button>
        <button type="button" disabled={context.busy} aria-label={`${property.name} Keyframe bei ${keyCompTime(key.time, context).toFixed(3)} Sekunden löschen`}
          onClick={() => { void context.execute("engine.batch", keyEditBatch(property, context, key.time, "keys.delete")); }}>Löschen</button>
      </div>)}
    </details>
  </div>;
}
