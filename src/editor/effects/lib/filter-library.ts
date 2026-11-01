import type { LibraryEntry, LibraryFilter, LibraryPreferences } from "../types/effect-library";

export function filterLibrary(entries: LibraryEntry[], filter: LibraryFilter, preferences: LibraryPreferences): LibraryEntry[] {
  const terms = filter.search.trim().toLocaleLowerCase().split(/\s+/);
  const visible = entries.filter((entry) => {
    if (filter.category && entry.category !== filter.category) return false;
    if (filter.collection === "favorites" && !preferences.favorites.includes(entry.key)) return false;
    if (filter.collection === "recent" && !preferences.recent.includes(entry.key)) return false;
    const text = `${entry.name} ${entry.category} ${entry.id} ${entry.description ?? ""}`.toLocaleLowerCase();
    return terms.every((term) => text.includes(term));
  });
  if (filter.collection === "recent") return visible.sort((a, b) => preferences.recent.indexOf(a.key) - preferences.recent.indexOf(b.key));
  return visible.sort((a, b) => a.name.localeCompare(b.name));
}
