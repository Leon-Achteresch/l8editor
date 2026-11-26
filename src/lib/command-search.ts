import type { SearchableCommand } from "@/types/command-search";

function normalize(value: string) {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function prepareField(value: string) {
  const text = normalize(value);
  const expanded = value.replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
  const words = expanded === value ? text.split(" ") : normalize(expanded).split(" ");
  return { text, words };
}

function tokenScore(token: string, { text, words }: ReturnType<typeof prepareField>) {
  if (words.includes(token)) return 100;
  if (words.some((word) => word.startsWith(token))) return 80;
  if (text.includes(token)) return 60;
  // Keep short queries precise; fuzzy abbreviations may skip at most two
  // letters within a word, rather than matching across a whole description.
  if (token.length < 3) return 0;
  for (const word of words) {
    if (word.length - token.length > 2) continue;
    let matched = 0;
    for (const char of word) {
      if (char === token[matched]) matched++;
    }
    if (matched === token.length) return 20;
  }
  return 0;
}

export function createCommandSearch<T extends SearchableCommand>(items: T[]) {
  const entries = items.map(item => ({
    item,
    fields: [item.label, item.group ?? "", ...(item.keywords ?? [])].map(prepareField),
  }));

  return (query: string): T[] => {
    const normalized = normalize(query);
    if (!normalized) return items;
    const tokens = normalized.split(" ");
    const matches: { item: T; score: number }[] = [];

    for (const { item, fields } of entries) {
      const label = fields[0].text;
      let score = label === normalized ? 10000 : label.startsWith(normalized) ? 2000 : 0;
      for (const token of tokens) {
        let best = 0;
        for (let index = 0; index < fields.length; index++) {
          const match = tokenScore(token, fields[index]);
          if (match) best = Math.max(best, match + (index === 0 ? 40 : 0));
        }
        if (!best) {
          score = 0;
          break;
        }
        score += best;
      }
      if (score) matches.push({ item, score });
    }
    return matches.sort((a, b) => b.score - a.score).map(({ item }) => item);
  };
}

export type { SearchableCommand } from "@/types/command-search";
