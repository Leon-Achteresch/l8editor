import { ArrowUp, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMotionPreset } from "./hooks/use-motion-preset";
import type { MotionPresetsProps } from "./types/motion-preset";
import "./motion-presets.css";

export function MotionPresets(props: MotionPresetsProps) {
  const { apply, message, error, pending } = useMotionPreset(props);
  return <section className="motion-presets" aria-label="Animationsvorlagen">
    <div><span>Animation</span><small>0,6 s ab Abspielkopf</small></div>
    <div>
      <Button variant="outline" size="sm" disabled={props.context.busy || pending} onClick={() => void apply("fade")}><Sparkles size={13} aria-hidden="true" />Einblenden</Button>
      <Button variant="outline" size="sm" disabled={props.context.busy || pending} onClick={() => void apply("rise")}><ArrowUp size={13} aria-hidden="true" />Von unten</Button>
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
