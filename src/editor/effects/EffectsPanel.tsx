import { Clock3, Search, SlidersHorizontal, Sparkles, Star, WandSparkles } from "lucide-react";
import { useId, useRef } from "react";
import type { KeyboardEvent } from "react";
import { m } from "motion/react";
import { Illustration } from "@/components/illustration/Illustration";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionPresets } from "../animation/MotionPresets";
import { LibraryRow } from "./LibraryRow";
import { LibraryDetail } from "./LibraryDetail";
import { useEffectLibrary } from "./hooks/use-effect-library";
import { useLibraryFocus } from "./hooks/use-library-focus";
import { useLibraryApply } from "./hooks/use-library-apply";
import { isLibraryNavigationKey, nextLibraryIndex } from "./lib/library-navigation";
import type { EffectsPanelProps } from "../inspector/types/properties";
import "./effect-library.css";

export function EffectsPanel({ context, tree = null, onShowProperties }: EffectsPanelProps) {
  const { reveal } = useMotionFeedback();
  const library = useEffectLibrary();
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const resultsId = useId();
  useLibraryFocus({ input: searchInput, onFocus: (kind) => { library.changeKind(kind); library.resetFilters(); } });
  const { apply, pending, message, error } = useLibraryApply({ context, tree, onApplied: library.remember });
  function navigate(event: KeyboardEvent<HTMLInputElement | HTMLUListElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const fromSearch = event.currentTarget === searchInput.current;
    if (!fromSearch && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      searchInput.current?.focus();
      return;
    }
    if (fromSearch && event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const list = results.current;
    if (!list || !library.visible.length || !isLibraryNavigationKey(event.key)) return;
    const currentRow = fromSearch ? null : document.activeElement?.closest("li");
    const current = currentRow ? Array.prototype.indexOf.call(list.children, currentRow) : -1;
    const index = nextLibraryIndex(current, library.visible.length, event.key);
    event.preventDefault();
    event.stopPropagation();
    library.setSelected(library.visible[index].key);
    list.children[index]?.querySelector<HTMLElement>(".effect-library-entry")?.focus();
  }
  const quickMotion = library.kind === "preset" && !library.search.trim() && !library.category && library.collection === "all";
  return <m.section {...reveal} className="effects-panel effect-library" aria-label="Effektbibliothek">
    <div className="effect-library-kinds" data-studio-control="segmented" role="group" aria-label="Bibliotheksbereich">
      <Button variant="ghost" size="sm" aria-pressed={library.kind === "effect"} onClick={() => library.changeKind("effect")}><Sparkles size={13} aria-hidden="true" />Effekte</Button>
      <Button variant="ghost" size="sm" aria-pressed={library.kind === "preset"} onClick={() => library.changeKind("preset")}><WandSparkles size={13} aria-hidden="true" />Animationen</Button>
    </div>
    <label className="effect-library-search"><Search size={13} aria-hidden="true" /><Input ref={searchInput} data-studio-control="field" aria-label="Effekte und Animationen suchen" aria-controls={resultsId} aria-keyshortcuts="ArrowDown ArrowUp" placeholder="Suchen …" value={library.search} onChange={(event) => library.setSearch(event.target.value)} onKeyDown={navigate} /></label>
    <div className="effect-library-collections" data-studio-control="segmented" role="group" aria-label="Bibliothek filtern">
      <Button size="xs" variant="ghost" aria-pressed={library.collection === "all"} onClick={() => library.setCollection("all")}>Alle</Button>
      <Button size="xs" variant="ghost" aria-pressed={library.collection === "favorites"} onClick={() => library.setCollection("favorites")}><Star size={12} aria-hidden="true" />Favoriten</Button>
      <Button size="xs" variant="ghost" aria-pressed={library.collection === "recent"} onClick={() => library.setCollection("recent")}><Clock3 size={12} aria-hidden="true" />Zuletzt</Button>
    </div>
    <StudioSelect aria-label="Kategorie" value={library.category} onValueChange={library.setCategory} options={[{ value: "", label: "Alle Kategorien" }, ...library.categories.map((category) => ({ value: category, label: category }))]} />
    <div className="effect-library-results">
      {quickMotion && context && tree && <MotionPresets key={`${context.comp}:${context.layer}`} context={context} tree={tree} />}
      <header><span>{library.kind === "effect" ? "Effekte" : "Vorlagen"}</span><small>{library.visible.length}</small></header>
      {library.query.isLoading && <p role="status">Bibliothek wird geladen …</p>}
      {library.query.isError && <div role="alert" className="effect-library-empty"><p>{library.query.error?.message}</p><Button variant="outline" size="sm" onClick={() => void library.query.refetch()}>Erneut laden</Button></div>}
      {!library.query.isLoading && !library.query.isError && !library.visible.length && <div className="effect-library-empty"><Illustration name="search" size={96} /><p>{library.collection === "favorites" ? "Noch keine passenden Favoriten." : library.collection === "recent" ? "Noch keine passenden Anwendungen." : "Keine passenden Effekte oder Vorlagen."}</p><Button variant="ghost" size="sm" onClick={library.resetFilters}>Alle anzeigen</Button></div>}
      <SharedTooltipProvider><ul ref={results} id={resultsId} aria-label={library.kind === "effect" ? "Effekte" : "Animationsbibliothek"} onKeyDown={navigate}>
        {library.visible.map((entry) => <LibraryRow key={entry.key} entry={entry} selected={library.selection?.key === entry.key}
          favorite={library.preferences.favorites.includes(entry.key)} disabled={!context || context.busy || pending || Boolean(entry.error)}
          onSelect={() => library.setSelected(entry.key)} onApply={() => void apply(entry)} onFavorite={() => library.toggleFavorite(entry.key)} />)}
      </ul></SharedTooltipProvider>
    </div>
    <div className="effect-library-footer" data-selected={Boolean(library.selection)}>
      {library.selection ? <LibraryDetail entry={library.selection} context={context} pending={pending} onApply={() => { if (library.selection) void apply(library.selection); }} />
        : <p className="effect-library-hint">{context ? "Auswählen zum Entdecken. Doppelklick zum Anwenden." : "Bibliothek entdecken. Zum Anwenden eine Ebene wählen."}</p>}
      {message && <div className="effect-library-feedback"><p role="status">{message}</p>{onShowProperties && <Button variant="ghost" size="sm" onClick={onShowProperties}><SlidersHorizontal size={13} aria-hidden="true" />Parameter bearbeiten</Button>}</div>}
      {error && <p role="alert" className="effect-library-error">{error}</p>}
      {library.storageError && <p role="alert" className="effect-library-error">{library.storageError}</p>}
    </div>
  </m.section>;
}
