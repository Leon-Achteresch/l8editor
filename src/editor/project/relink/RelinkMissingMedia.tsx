import { FolderSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RelinkMissingEntry } from "./RelinkMissingEntry";
import { useRelinkMissing } from "./hooks/use-relink-missing";
import type { RelinkMissingMediaProps } from "./types/relink";
import "./relink.css";

export function RelinkMissingMedia(props: RelinkMissingMediaProps) {
  const state = useRelinkMissing(props);
  return (
    <section className="relink" aria-label="Fehlende Medien">
      <ul className="relink-list">
        {props.missing.map(media => (
          <RelinkMissingEntry key={media.item} media={media} link={state.links[media.item]} result={state.search[media.item]}
            disabled={state.pending} onChoose={() => void state.chooseFile(media.item, media.name)} />
        ))}
      </ul>
      {state.error && <p role="alert">{state.error}</p>}
      <div className="relink-actions">
        <Button variant="outline" size="sm" disabled={state.pending} onClick={() => void state.chooseFolder()}>
          <FolderSearch size={14} aria-hidden="true" />
          Ordner wählen
        </Button>
        <Button size="sm" disabled={state.pending || state.count === 0} onClick={() => void state.confirm()}>
          {state.count > 0 ? `${state.count} verknüpfen` : "Verknüpfen"}
        </Button>
      </div>
    </section>
  );
}
