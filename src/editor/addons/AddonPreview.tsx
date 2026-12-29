import { useState } from "react";
import { Pause, Play, Smartphone } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { previewSummary } from "./lib/addon-messages";
import type { AddonPreviewProps } from "./types/addon-preview";

export function AddonPreview({ name, preview }: AddonPreviewProps) {
  const [safe, setSafe] = useState(false);
  const { plan, error, pending, playing } = preview;
  const [left, top, right, bottom] = plan?.safe ?? [0, 0, 1, 1];
  const inset = `${top * 100}% ${(1 - right) * 100}% ${(1 - bottom) * 100}% ${left * 100}%`;
  const ratio = plan ? plan.width / plan.height : 9 / 16;
  return <section className="addon-preview" aria-label="Vorschau" aria-busy={pending}>
    <div className="addon-preview-stage" style={{ aspectRatio: ratio, width: `min(100%, calc(var(--addon-preview-height) * ${ratio}))` }}>
      <canvas ref={preview.canvas} role="img" aria-label={`Vorschau: ${name}`} hidden={!plan} />
      {safe && plan && <span className="addon-preview-safe" style={{ inset }} aria-hidden="true" />}
      {pending && <span className="addon-preview-pending" aria-hidden="true" />}
    </div>
    <div className="addon-preview-bar">
      <IconButton icon={playing ? <Pause /> : <Play />} title={playing ? "Vorschau anhalten" : "Vorschau abspielen"} tooltip={playing ? "Vorschau anhalten" : "Vorschau abspielen"} size="icon-sm" disabled={!plan} onClick={preview.toggle} />
      <span className="addon-preview-progress" aria-hidden="true"><span ref={preview.progress} /></span>
      <small>{plan ? previewSummary(plan) : "Wird erstellt …"}</small>
      <IconButton icon={<Smartphone />} title="Sichere Ränder" tooltip="Außerhalb liegen in Kurzvideo-Apps Knöpfe und Texte. Das Add-on bleibt innerhalb." size="icon-sm" aria-pressed={safe} disabled={!plan} onClick={() => setSafe(!safe)} />
    </div>
    {error ? <p role="alert" className="studio-error">{error}</p> : plan?.notes.map((note) => <p key={note} role="status" className="studio-note">{note}</p>)}
  </section>;
}
