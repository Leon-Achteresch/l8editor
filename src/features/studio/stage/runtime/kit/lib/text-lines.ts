export function breakLines(text: string, width: number, measure: (line: string) => number): string[] {
  const rows = text.replace(/\r/g, "").split("\n").map((row) => row.trim().replace(/[ \t]+/g, " "));
  if (width <= 0) return rows;
  return rows.flatMap((row) => row.split(" ").reduce<string[]>((lines, word) => {
    const current = lines.at(-1);
    if (current === undefined) return [word];
    const longer = `${current} ${word}`;
    return measure(longer) <= width ? [...lines.slice(0, -1), longer] : [...lines, word];
  }, []));
}
