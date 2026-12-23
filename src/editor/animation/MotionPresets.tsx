import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { useState } from "react";
import { ArrowRight, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMotionPreset } from "./hooks/use-motion-preset";
import { DEFAULT_MOTION_OPTIONS, MOTION_DURATIONS, QUICK_MOTION_PRESETS } from "./lib/motion-preset-definitions";
import { MotionPresetCard } from "./MotionPresetCard";
import type { MotionPreset, MotionPresetOptions, MotionPresetsProps } from "./types/motion-preset";
import "./motion-presets.css";

export function MotionPresets(props: MotionPresetsProps) {
  const { apply, message, error, pending } = useMotionPreset(props);
  const [selected, setSelected] = useState<MotionPreset>("fade");
  const [options, setOptions] = useState<MotionPresetOptions>(DEFAULT_MOTION_OPTIONS);
  const disabled = props.context.busy || pending;
  return <section className="motion-presets" aria-label="Animationsvorlagen">
    <header><span><WandSparkles size={13} aria-hidden="true" />Schnell animieren</span><small>Ab Abspielkopf</small></header>
    <div className="motion-preset-direction" data-studio-control="segmented" role="group" aria-label="Animationsrichtung">
      <Button variant="ghost" size="xs" {...guideAnchor("motion.in")} aria-pressed={options.direction === "in"} onClick={() => setOptions((current) => ({ ...current, direction: "in" }))}>Einblenden</Button>
      <Button variant="ghost" size="xs" {...guideAnchor("motion.out")} aria-pressed={options.direction === "out"} onClick={() => setOptions((current) => ({ ...current, direction: "out" }))}>Ausblenden</Button>
    </div>
    <div className="motion-preset-grid">
      {QUICK_MOTION_PRESETS.map((preset) => <MotionPresetCard key={preset.id} preset={preset.id} name={preset.name} options={options}
        selected={selected === preset.id} disabled={disabled} onSelect={() => setSelected(preset.id)} onApply={() => void apply(preset.id, options)} />)}
    </div>
    <div className="motion-preset-timing"><span>Dauer</span><div data-studio-control="segmented" role="group" aria-label="Animationsdauer">
      {MOTION_DURATIONS.map((duration) => <Button key={duration} size="xs" variant="ghost" aria-pressed={options.duration === duration}
        onClick={() => setOptions((current) => ({ ...current, duration }))}>{duration.toLocaleString("de-DE")} s</Button>)}
    </div></div>
    <Button variant="outline" size="sm" className="motion-preset-apply" {...guideAnchor("motion.apply")} disabled={disabled} onClick={() => void apply(selected, options)}>
      {pending ? "Wird angewendet …" : "Animation anwenden"}<ArrowRight size={13} aria-hidden="true" />
    </Button>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
