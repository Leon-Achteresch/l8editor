import { Button } from "@/components/ui/button";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { MotionOptionsPanel } from "./MotionOptionsPanel";
import type { LibraryDetailProps } from "./types/effect-library";

export function LibraryDetail({ entry, destination, misfit, layerCount, options, applied, disabled, pending, onApply, onOptions }: LibraryDetailProps) {
  const action = entry.kind === "effectValues" ? "Startwerte hinzufügen" : applied ? "Noch einmal" : "Anwenden";
  const source = [entry.category, entry.original !== entry.name && entry.original].filter(Boolean).join(" · ");
  return <div className="effect-library-detail">
    <div className="effect-library-detail-head">
      <div>
        <strong title={entry.name}>{entry.name}</strong>
        {!entry.motion && <small title={source}>{source}</small>}
        <small>{misfit ?? (destination ? `Ziel: ${destination}` : "Wähle eine Ebene zum Anwenden.")}</small>
      </div>
      <Button {...guideAnchor("effects.apply", entry.original)} variant={applied ? "outline" : "default"} size="sm" disabled={disabled || pending || Boolean(misfit) || Boolean(entry.error)} onClick={onApply}>{pending ? "Läuft …" : action}</Button>
    </div>
    {entry.error && <p role="alert" className="effect-library-error">{entry.error}</p>}
    {entry.motion && options
      ? <MotionDisclosure title="Anpassen"><p>{entry.motion.description}</p><MotionOptionsPanel preset={entry.motion} options={options} layerCount={layerCount} onChange={onOptions} /></MotionDisclosure>
      : <p>{entry.description}</p>}
  </div>;
}
