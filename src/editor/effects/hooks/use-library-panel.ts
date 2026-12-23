import { useCallback, useEffect, useRef } from "react";
import { useSearchResultNavigation } from "../../hooks/use-search-result-navigation";
import { addsLayer, layerMisfit } from "../lib/layer-fit";
import type { LibraryEntry } from "../types/effect-library";
import type { EffectsPanelProps, LibraryStage } from "../types/effects-panel";
import type { MotionOptions } from "../types/motion-preset";
import { useEffectLibrary } from "./use-effect-library";
import { useLibraryApply } from "./use-library-apply";
import { useLibraryDrag } from "./use-library-drag";
import { useLibraryFocus } from "./use-library-focus";
import { useMotionOptions } from "./use-motion-options";

function selectedLayers(stage: LibraryStage | null) {
  return stage?.selected.flatMap((id) => stage.layers.find((layer) => layer.id === id) ?? []) ?? [];
}

export function useLibraryPanel({ active = true, context, stage = null, timeline }: Pick<EffectsPanelProps, "active" | "context" | "stage" | "timeline">) {
  const library = useEffectLibrary(active, Boolean(timeline));
  const navigation = useSearchResultNavigation(library.visible, ".effect-library-entry", (entry) => library.setSelected(entry.key));
  useLibraryFocus({ input: navigation.searchInput, onFocus: (kind) => { library.changeKind(kind); library.resetFilters(); } });
  const { apply, tune, pending, message, error, live, addedAfter } = useLibraryApply({ context, stage, onApplied: library.remember });
  const { optionsOf, change } = useMotionOptions();
  const { selection, setSelected } = library;
  const { results: list } = navigation;
  const { kind, category, collection, search } = library;
  useEffect(() => { for (let box = list.current?.parentElement; box?.closest(".effect-library"); box = box.parentElement) box.scrollTop = 0; }, [list, kind, category, collection, search]);
  const selectedKey = selection?.key;
  useEffect(() => { if (selectedKey) list.current?.querySelector('[data-selected=true] .effect-library-entry')?.scrollIntoView?.({ block: "nearest", behavior: "instant" }); }, [list, selectedKey]);
  const layers = selectedLayers(stage);
  const disabled = !context || (stage ? stage.busy : context.busy) || pending;
  const tryOut = useRef((_entry: LibraryEntry) => {});
  useEffect(() => { tryOut.current = (entry) => { if (!layerMisfit(entry, layers)) void apply(entry, { options: optionsOf(entry), swap: true }); }; });
  const applyEntry = useCallback((entry: LibraryEntry) => tryOut.current(entry), []);
  const { drag, begin } = useLibraryDrag({
    stage,
    onStart: (entry) => setSelected(entry.key),
    onDrop: (entry, dropped) => { void apply(entry, { options: optionsOf(entry), layers: dropped.map((layer) => layer.id), swap: true }); },
  });
  const applied = Boolean(selection && live?.key === selection.key);
  const changeOptions = (entry: LibraryEntry, next: Partial<MotionOptions>) => {
    change(entry, next);
    const current = optionsOf(entry);
    if (applied && current) void tune(entry, { ...current, ...next });
  };
  const detail = selection && {
    entry: selection,
    destination: addsLayer(selection) ? "neue Ebene ganz hinten" : layers.length > 1 ? `${layers.length} Ebenen` : context ? context.layerName ?? `Ebene #${context.layer}` : null,
    misfit: layerMisfit(selection, layers),
    layerCount: layers.length,
    options: optionsOf(selection),
    applied,
    disabled: addsLayer(selection) ? !stage || stage.busy || pending : disabled,
    pending,
    onApply: () => { void apply(selection, { options: optionsOf(selection) }); },
    onOptions: (next: Partial<MotionOptions>) => changeOptions(selection, next),
  };
  const results = {
    entries: library.visible,
    grouped: library.kind !== "effect" && library.collection !== "recent" && !library.search.trim() && !library.category,
    selection,
    favorites: library.preferences.favorites,
    layers,
    resultsId: navigation.resultsId,
    list: navigation.results,
    onKeyDown: navigation.navigate,
    onSelect: setSelected,
    onApply: applyEntry,
    onFavorite: library.toggleFavorite,
    onDragStart: begin,
  };
  return { library, navigation, drag, detail, results, feedback: { message, error, addedAfter, start: live?.start ?? null } };
}
