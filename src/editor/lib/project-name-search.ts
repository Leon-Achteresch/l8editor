function foldName(value: string) {
  return value.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").toLowerCase().replaceAll("ß", "ss");
}

export function projectNameMatcher(query: string) {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const terms = foldName(trimmed).split(/\s+/u);
  return (name: string) => {
    const folded = foldName(name);
    return terms.every(term => folded.includes(term));
  };
}
