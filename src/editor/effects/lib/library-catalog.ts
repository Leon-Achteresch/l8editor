import { foldSearchName } from "../../lib/fold-search-name";
import type { LibraryEntry, LibraryFilter, LibraryPreferences } from "../types/effect-library";

export function createLibraryCatalog(entries: LibraryEntry[]) {
  const categories = [...new Set(entries.map(entry => entry.category))].sort();
  const index = entries.map(entry => ({
    entry,
    name: foldSearchName(entry.name),
    text: foldSearchName(`${entry.name} ${entry.category} ${entry.id} ${entry.description ?? ""}`),
  })).sort((a, b) => a.entry.name.localeCompare(b.entry.name));
  const byKey = new Map(index.map(item => [item.entry.key, item]));

  function search(filter: LibraryFilter, preferences: LibraryPreferences) {
    const recent = filter.collection === "recent";
    const candidates = recent ? [...new Set(preferences.recent)].flatMap(key => byKey.get(key) ?? []) : index;
    const favorites = filter.collection === "favorites" ? new Set(preferences.favorites) : null;
    const query = foldSearchName(filter.search.trim()).replace(/\s+/gu, " ");
    const terms = query ? query.split(" ") : [];
    const matches = candidates.filter(({ entry, text }) =>
      (!filter.category || entry.category === filter.category) &&
      (!favorites || favorites.has(entry.key)) &&
      terms.every(term => text.includes(term)),
    );
    if (!query || recent) return matches.map(item => item.entry);

    const exact: LibraryEntry[] = [];
    const prefixes: LibraryEntry[] = [];
    const otherNames: LibraryEntry[] = [];
    const metadata: LibraryEntry[] = [];
    for (const { entry, name } of matches) {
      if (name === query) exact.push(entry);
      else if (name.startsWith(query)) prefixes.push(entry);
      else if (terms.every(term => name.includes(term))) otherNames.push(entry);
      else metadata.push(entry);
    }
    return [...exact, ...prefixes, ...otherNames, ...metadata];
  }
  return { categories, search };
}
