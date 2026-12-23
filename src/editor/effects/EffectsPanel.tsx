import { Clock3, Search, Star } from "lucide-react";
import { m } from "motion/react";
import { Illustration } from "@/components/illustration/Illustration";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { TransitionLibrary } from "../transitions/TransitionLibrary";
import { LibraryDetail } from "./LibraryDetail";
import { LibraryDragGhost } from "./LibraryDragGhost";
import { LibraryFeedback } from "./LibraryFeedback";
import { LibraryResults } from "./LibraryResults";
import { useLibraryPanel } from "./hooks/use-library-panel";
import { EMPTY_LIBRARY, libraryHint } from "./lib/library-messages";
import type { EffectsPanelProps } from "./types/effects-panel";
import "./effect-library.css";

export function EffectsPanel({ active = true, context, stage = null, timeline, onShowProperties, onPreview }: EffectsPanelProps) {
  const { reveal } = useMotionFeedback();
  const { library, navigation, drag, detail, results, feedback } = useLibraryPanel({ active, context, stage, timeline });
  return <m.section {...reveal} className="effects-panel effect-library" aria-label="Effektbibliothek">
    <div className="effect-library-kinds" data-studio-control="segmented" role="group" aria-label="Bibliotheksbereich">
      <Button variant="ghost" size="sm" {...guideAnchor("effects.motions")} aria-pressed={library.kind === "preset"} onClick={() => library.changeKind("preset")}>Animationen</Button>
      <Button variant="ghost" size="sm" aria-pressed={library.kind === "look"} onClick={() => library.changeKind("look")}>Looks</Button>
      <Button variant="ghost" size="sm" {...guideAnchor("effects.effects")} aria-pressed={library.kind === "effect"} onClick={() => library.changeKind("effect")}>Effekte</Button>
      {timeline && <Button variant="ghost" size="sm" aria-pressed={library.kind === "transition"} onClick={() => library.changeKind("transition")}>Übergänge</Button>}
    </div>
    {timeline && library.kind === "transition" ? <TransitionLibrary {...timeline} active={active} /> : <>
    <div className="effect-library-find">
      <label className="effect-library-search" {...guideAnchor("effects.search")}><Search size={13} aria-hidden="true" /><Input ref={navigation.searchInput} data-studio-control="field" aria-label="Effekte und Animationen suchen" aria-controls={navigation.resultsId} aria-keyshortcuts="ArrowDown ArrowUp" placeholder="Suchen …" value={library.search} onChange={(event) => library.setSearch(event.target.value)} onKeyDown={navigation.navigate} /></label>
      <StudioSelect aria-label="Kategorie" value={library.category} onValueChange={library.setCategory} options={[{ value: "", label: "Alle Kategorien" }, ...library.categories.map((category) => ({ value: category, label: category }))]} />
    </div>
    <div className="effect-library-collections" data-studio-control="segmented" role="group" aria-label="Bibliothek filtern">
      <Button size="xs" variant="ghost" aria-pressed={library.collection === "all"} onClick={() => library.setCollection("all")}>Alle</Button>
      <Button size="xs" variant="ghost" aria-pressed={library.collection === "favorites"} onClick={() => library.setCollection("favorites")}><Star size={12} aria-hidden="true" />Favoriten</Button>
      <Button size="xs" variant="ghost" aria-pressed={library.collection === "recent"} onClick={() => library.setCollection("recent")}><Clock3 size={12} aria-hidden="true" />Zuletzt</Button>
    </div>
    <div className="effect-library-results">
      {library.query.isLoading && <p role="status">Bibliothek wird geladen …</p>}
      {library.query.isError && <div role="alert" className="effect-library-empty"><p>{library.query.error?.message}</p><Button variant="outline" size="sm" onClick={() => void library.query.refetch()}>Erneut laden</Button></div>}
      {!library.query.isLoading && !library.query.isError && !library.visible.length && <div className="effect-library-empty"><Illustration name="search" size={96} /><p>{EMPTY_LIBRARY[library.collection]}</p><Button variant="ghost" size="sm" onClick={library.resetFilters}>Alle anzeigen</Button></div>}
      <LibraryResults {...results} />
    </div>
    <div className="effect-library-footer" data-selected={Boolean(detail)}>
      {detail ? <LibraryDetail {...detail} /> : <p className="effect-library-hint">{libraryHint(library.kind, results.layers.length > 0)}</p>}
      <LibraryFeedback {...feedback} onPreview={onPreview} onShowProperties={onShowProperties} />
      {library.storageError && <p role="alert" className="effect-library-error">{library.storageError}</p>}
    </div>
    </>}
    {drag && <LibraryDragGhost drag={drag} />}
  </m.section>;
}
