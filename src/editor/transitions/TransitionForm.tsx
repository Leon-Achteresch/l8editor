import { Trash2 } from "lucide-react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTransitionForm } from "./hooks/use-transition-form";
import { MAX_TRANSITION_SECONDS } from "./lib/edge-time";
import { ALIGN_OPTIONS, joinAlign } from "./lib/join-align";
import { DIRECTION_OPTIONS, TRANSITION_OPTIONS, curveOptions, isDirectional } from "./lib/transition-catalog";
import type { TransitionFormProps } from "./types/transitions";

export function TransitionForm(props: TransitionFormProps) {
  const { clip, side, medium, edge, frameRate } = props;
  const form = useTransitionForm(props);
  const align = edge.window ? joinAlign(edge.window, side === "start" ? clip.in : clip.out, frameRate) : null;
  return <form className="studio-form transition-form" noValidate onSubmit={(event) => { event.preventDefault(); void form.saveDuration(); }}>
    <strong>{edge.window ? "Übergang" : side === "start" ? "Einblenden" : "Ausblenden"} · {medium === "video" ? "Bild" : "Ton"}</strong>
    {medium === "video" && <div className="studio-field"><span>Art</span>
      <StudioSelect aria-label="Art" value={edge.kind ?? "dissolve"} disabled={form.busy} options={TRANSITION_OPTIONS} onValueChange={(kind) => { void form.change({ kind }); }} />
    </div>}
    {medium === "video" && isDirectional(edge.kind) && <div className="studio-field"><span>Richtung</span>
      <StudioSelect aria-label="Richtung" value={edge.direction ?? "right"} disabled={form.busy} options={DIRECTION_OPTIONS} onValueChange={(direction) => { void form.change({ direction }); }} />
    </div>}
    <label className="studio-field">Dauer (s)
      <Input data-studio-control="field" type="number" min={1 / frameRate} max={MAX_TRANSITION_SECONDS} step={1 / frameRate} value={form.duration} aria-invalid={!form.valid} disabled={form.busy}
        onChange={(event) => form.setDuration(event.target.value)} onBlur={() => { void form.saveDuration(); }} />
    </label>
    <div className="studio-field"><span>Verlauf</span>
      <StudioSelect aria-label="Verlauf" value={edge.curve} disabled={form.busy} options={curveOptions(medium)} onValueChange={(curve) => { void form.change({ curve }); }} />
    </div>
    {align !== null && <div className="studio-field"><span>Lage</span>
      <StudioSelect aria-label="Lage" value={align} disabled={form.busy} options={align ? ALIGN_OPTIONS : [{ value: "", label: "Eigene Lage" }, ...ALIGN_OPTIONS]} onValueChange={(next) => { if (next) void form.change({ align: next }); }} />
    </div>}
    {edge.repeatsFrames && <p role="status" className="studio-note">{medium === "video" ? "Zu wenig Material: Randbilder werden wiederholt." : "Zu wenig Material: Der Ton fehlt am Rand."}</p>}
    <Button variant="ghost" size="sm" disabled={form.busy} onClick={() => { void form.remove(); }}><Trash2 aria-hidden="true" />Entfernen</Button>
  </form>;
}
