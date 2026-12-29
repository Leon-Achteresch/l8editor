const ENGLISH = /\b(the|is|are|no|cannot|can't|unknown|expected|must|select|has|needs|invalid|nothing|not a|open|choose)\b/;
const GERMAN = /\b(nicht|konnte|kein|keine|wurde|ist|wähle)\b/i;
const QUOTED = /„[^“]*“|"[^"]*"|`[^`]*`/g;

export function looksEnglish(text: string) {
  const words = text.replace(QUOTED, "");
  return ENGLISH.test(words) && !GERMAN.test(words);
}
