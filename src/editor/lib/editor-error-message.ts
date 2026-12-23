import { INVALID_RESPONSE_MESSAGE } from "@/lib/error-message";
import { clipErrorText } from "./clip-error-texts";
import { importErrorText } from "./import-error-text";

function isSerializedData(error: string) {
  if (!/^\s*[[{]/.test(error)) return false;
  try { return typeof JSON.parse(error) === "object"; }
  catch { return false; }
}

export function editorErrorMessage(error: string) {
  if (isSerializedData(error)) return { summary: INVALID_RESPONSE_MESSAGE, details: error.trim() };
  const lineBreak = error.indexOf("\n");
  if (lineBreak > 0) return { summary: importErrorText(error) ?? error.slice(0, lineBreak), details: error.slice(lineBreak + 1).trim() };
  const summary = error.includes("[projectVersion] requires a saved project name") ? "Für [projectVersion] muss der gespeicherte Projektname mit „ N“ oder „_vN“ enden (nur Ziffern von 0 bis 9)."
    : error.includes("a render never replaces") ? "Die Ausgabe würde eine Projektquelle überschreiben. Wähle einen anderen Dateinamen oder Ordner."
    : error.includes("a render never writes one file twice") ? "Mehrere Ausgaben verwenden dieselbe Datei. Wähle unterschiedliche Namen oder Ordner."
    : error.startsWith("cannot read ") ? "Datei konnte nicht geöffnet werden."
    : error.startsWith("cannot write ") ? "Datei konnte nicht gespeichert werden."
    : error.includes("nothing to undo") ? "Es gibt nichts rückgängig zu machen."
    : error.includes("nothing to redo") ? "Es gibt nichts zu wiederholen."
    : error === "not a text project file" ? "Diese Datei ist kein lesbares Projekt."
    : error.includes("is not a project L8 Engine can open") ? "Projektdatei ist beschädigt oder nicht unterstützt."
    : error.includes("select a property in the timeline") ? "Wähle zuerst einen Keyframe der Eigenschaft aus oder klicke mit Alt auf ihre Stoppuhr."
    : clipErrorText(error) ?? error;
  return { summary, details: summary === error ? "" : error };
}
