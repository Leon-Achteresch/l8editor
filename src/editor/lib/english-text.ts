const ENGLISH = /\b(the|is|are|no|cannot|can't|unknown|expected|must|select|has|needs|invalid|nothing|not a|open)\b/;

export function looksEnglish(text: string) {
  return ENGLISH.test(text);
}
