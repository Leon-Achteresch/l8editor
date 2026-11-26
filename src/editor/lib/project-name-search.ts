import { foldSearchName } from "./fold-search-name";

export function projectNameMatcher(query: string) {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const terms = foldSearchName(trimmed).split(/\s+/u);
  return (name: string) => {
    const folded = foldSearchName(name);
    return terms.every(term => folded.includes(term));
  };
}
