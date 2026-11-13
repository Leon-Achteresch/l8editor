import { INVALID_RESPONSE_MESSAGE } from "@/lib/error-message";

const SERIALIZED_ISSUES = /^\s*[[{]/;

export function editorErrorMessage(error: string) {
  if (SERIALIZED_ISSUES.test(error)) return { summary: INVALID_RESPONSE_MESSAGE, details: error.trim() };
  const lineBreak = error.indexOf("\n");
  if (lineBreak > 0) return { summary: error.slice(0, lineBreak), details: error.slice(lineBreak + 1).trim() };
  const summary = error.includes("a render never replaces") ? "Die Ausgabe würde eine Projektquelle überschreiben. Wähle einen anderen Dateinamen oder Ordner."
    : error.includes("a render never writes one file twice") ? "Mehrere Ausgaben verwenden dieselbe Datei. Wähle unterschiedliche Namen oder Ordner."
    : error.startsWith("cannot read ") ? "Datei konnte nicht geöffnet werden."
    : error.startsWith("cannot write ") ? "Datei konnte nicht gespeichert werden."
    : error === "not a text project file" ? "Diese Datei ist kein lesbares Projekt."
    : error.includes("is not a project L8 Engine can open") ? "Projektdatei ist beschädigt oder nicht unterstützt."
    : error;
  return { summary, details: summary === error ? "" : error };
}
