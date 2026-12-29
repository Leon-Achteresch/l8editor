import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TransitionDragPreview } from "./TransitionDragPreview";
import { TransitionTile } from "./TransitionTile";
import { useTransitionDrag } from "./hooks/use-transition-drag";
import { useTransitionLibrary } from "./hooks/use-transition-library";
import { MAX_TRANSITION_SECONDS } from "./lib/edge-time";
import { DIRECTION_OPTIONS, SCOPE_OPTIONS, TRANSITION_KINDS, curveOptions, isDirectional } from "./lib/transition-catalog";
import type { TransitionLibraryProps } from "./types/transition-library";
import "./transitions.css";

export function TransitionLibrary(props: TransitionLibraryProps) {
  const library = useTransitionLibrary(props);
  const { settings } = library;
  const { drag, begin } = useTransitionDrag({ settings, disabled: props.busy || !library.valid, execute: props.execute });
  return <div className="transition-library">
    <div className="transition-library-scroll">
      <ul className="transition-library-tiles" aria-label="Übergänge">
        {TRANSITION_KINDS.map((kind) => <TransitionTile key={kind} kind={kind} selected={settings.kind === kind} standard={library.standard === kind}
          onSelect={(next) => library.change({ kind: next })} onApply={() => { void library.apply(); }} onDragStart={begin} />)}
      </ul>
      <div className="transition-library-settings">
        <label className="studio-field">Dauer (s)
          <Input data-studio-control="field" type="number" min={1 / props.frameRate} max={MAX_TRANSITION_SECONDS} step={0.1} value={library.duration} aria-invalid={!library.valid} onChange={(event) => library.setDuration(event.target.value)} />
        </label>
        <div className="studio-field"><span>Verlauf</span>
          <StudioSelect aria-label="Verlauf" value={settings.curve} options={curveOptions("video")} onValueChange={(value) => library.change({ curve: curveOptions("video").find((option) => option.value === value)?.value })} />
        </div>
        {isDirectional(settings.kind) && <div className="studio-field"><span>Richtung</span>
          <StudioSelect aria-label="Richtung" value={settings.direction} options={DIRECTION_OPTIONS} onValueChange={(value) => library.change({ direction: DIRECTION_OPTIONS.find((option) => option.value === value)?.value })} />
        </div>}
        <div className="studio-field"><span>Stelle</span>
          <StudioSelect aria-label="Stelle" value={library.scope} options={SCOPE_OPTIONS.map((option) => ({ ...option, disabled: option.value === "cuts" && props.selectedCount < 2 }))} onValueChange={(value) => { const next = SCOPE_OPTIONS.find((option) => option.value === value); if (next) library.setScope(next.value); }} />
        </div>
        <p className="studio-note">{props.selectedCount ? `${props.selectedCount} ${props.selectedCount === 1 ? "Ebene" : "Ebenen"} ausgewählt. Oder auf eine Schnittkante in der Timeline ziehen.` : "Auf eine Schnittkante in der Timeline ziehen."}</p>
      </div>
    </div>
    <footer className="transition-library-footer">
      <div className="transition-library-actions">
        <Button size="sm" disabled={!library.canApply} onClick={() => { void library.apply(); }}>{library.pending ? "Wird angewendet …" : "Übergang anwenden"}</Button>
        <Button size="sm" variant="outline" disabled={!library.valid || library.isStandard || library.saving} onClick={library.saveStandard}>Als Standard</Button>
      </div>
      {library.error && <p role="alert" className="studio-error">{library.error}</p>}
    </footer>
    {drag && <TransitionDragPreview drag={drag} direction={settings.direction} />}
  </div>;
}
