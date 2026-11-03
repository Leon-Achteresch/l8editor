export function editorErrorMessage(error: string) {
  const lineBreak = error.indexOf("\n");
  if (lineBreak > 0) return { summary: error.slice(0, lineBreak), details: error.slice(lineBreak + 1).trim() };
  const summary = error.startsWith("cannot read ") ? "Datei konnte nicht geöffnet werden."
    : error.startsWith("cannot write ") ? "Datei konnte nicht gespeichert werden."
    : error === "not a text project file" ? "Diese Datei ist kein lesbares Projekt."
    : error.includes("is not a project L8 Engine can open") ? "Projektdatei ist beschädigt oder nicht unterstützt."
    : error;
  return { summary, details: summary === error ? "" : error };
}
