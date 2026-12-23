import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { effectValuesQueryOptions } from "../lib/effect-values";
import { effectsQueryOptions } from "../lib/effects";
import { germanEffect } from "../lib/effect-names";
import { motionPresetsQueryOptions } from "../lib/motion-presets";
import { motionEntry } from "../lib/motion-entry";
import { createLibraryCatalog } from "../lib/library-catalog";
import { useLibraryPreferences } from "./use-library-preferences";
import type { LibraryCollection, LibraryEntry, LibraryKind } from "../types/effect-library";

export function useEffectLibrary(active: boolean, transitions: boolean) {
  const [chosenKind, setKind] = useState<LibraryKind>("preset");
  const kind = chosenKind === "transition" && !transitions ? "preset" : chosenKind;
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [collection, setCollection] = useState<LibraryCollection>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const showEffects = active && kind === "effect";
  const effects = useQuery({ ...effectsQueryOptions, enabled: showEffects });
  const presets = useQuery({ ...motionPresetsQueryOptions, enabled: active && (kind === "preset" || kind === "look") });
  const values = useQuery({ ...effectValuesQueryOptions, enabled: showEffects });
  const libraryPreferences = useLibraryPreferences();
  const catalog = useMemo(() => {
    const entries: LibraryEntry[] = kind === "effect"
      ? [
        ...(effects.data ?? []).map((effect): LibraryEntry => ({ id: effect.id, ...germanEffect(effect.id, effect.name, effect.category, effect.keywords), kind, key: `effect:${effect.id}` })),
        ...(values.data ?? []).map((preset): LibraryEntry => ({
          id: preset.path,
          key: `effectValues:${preset.path}`,
          name: preset.name,
          kind: "effectValues",
          category: "Eigene Startwerte",
          error: preset.error,
          description: `Werte am Abspielkopf vor Expressions, ohne Keyframes. Fügt einen Effekt hinzu.\n${preset.path}`,
        })),
      ]
      : (presets.data ?? []).map(motionEntry).filter((entry) => entry.kind === kind);
    return createLibraryCatalog(entries);
  }, [kind, effects.data, values.data, presets.data]);
  const { categories } = catalog;
  const visible = useMemo(() => catalog.search({ search, category, collection }, libraryPreferences.preferences),
    [catalog, search, category, collection, libraryPreferences.preferences]);
  const selection = useMemo(() => selected ? visible.find(entry => entry.key === selected) ?? null : null, [visible, selected]);
  const query = kind === "effect" ? { isLoading: effects.isLoading || values.isLoading, isError: effects.isError || values.isError, error: effects.error ?? values.error, refetch: () => Promise.all([effects.refetch(), values.refetch()]) } : presets;
  function changeKind(next: LibraryKind) {
    setKind(next);
    setCategory("");
    setSelected(null);
  }
  function resetFilters() {
    setSearch("");
    setCategory("");
    setCollection("all");
  }
  return { kind, changeKind, search, setSearch, category, setCategory, collection, setCollection, setSelected, categories, visible, selection, query, resetFilters, ...libraryPreferences };
}
