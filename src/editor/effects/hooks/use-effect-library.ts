import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { effectValuesQueryOptions } from "../lib/effect-values";
import { effectsQueryOptions } from "../lib/effects";
import { builtinPresetsQueryOptions } from "../lib/builtin-presets";
import { filterLibrary } from "../lib/filter-library";
import { useLibraryPreferences } from "./use-library-preferences";
import type { LibraryCollection, LibraryEntry, LibraryKind } from "../types/effect-library";

export function useEffectLibrary() {
  const [kind, setKind] = useState<LibraryKind>("effect");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [collection, setCollection] = useState<LibraryCollection>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const effects = useQuery(effectsQueryOptions);
  const presets = useQuery({ ...builtinPresetsQueryOptions, enabled: kind === "preset" });
  const values = useQuery({ ...effectValuesQueryOptions, enabled: kind === "effect" });
  const libraryPreferences = useLibraryPreferences();
  const entries: LibraryEntry[] = kind === "effect"
    ? [...(effects.data ?? []).map((effect) => ({ ...effect, kind, key: `effect:${effect.id}` })),
      ...(values.data ?? []).map((preset): LibraryEntry => ({ id: preset.path, key: `effectValues:${preset.path}`, name: preset.name, kind: "effectValues", category: "Eigene Startwerte", error: preset.error, description: `Werte am Abspielkopf vor Expressions, ohne Keyframes. Fügt einen Effekt hinzu.\n${preset.path}` }))]
    : (presets.data ?? []).map((preset) => ({ ...preset, description: preset.description ?? undefined, kind, key: `preset:${preset.id}` }));
  const categories = [...new Set(entries.map((entry) => entry.category))].sort();
  const visible = filterLibrary(entries, { search, category, collection }, libraryPreferences.preferences);
  const selection = visible.find((entry) => entry.key === selected) ?? null;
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
