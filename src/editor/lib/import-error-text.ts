const IMPORT_FAILED = "Nicht alle Dateien konnten importiert werden:";
const MORE = /^Weitere Fehler: (\d+)$/;
const UNREADABLE = /unsupported media|unrecognised format/;

const PATH = /^(?:[A-Za-z]:)?[\\/].*?(?=: )/;

function fileName(line: string) {
  return PATH.exec(line)?.[0].split(/[\\/]/).pop();
}

export function importErrorText(error: string) {
  const [heading, ...lines] = error.split("\n").filter(Boolean);
  if (heading !== IMPORT_FAILED || !lines.length) return null;
  const files = lines.filter((line) => !MORE.test(line));
  const more = lines.map((line) => MORE.exec(line)?.[1]).find(Boolean);
  const found = files.map(fileName);
  if (!found.every(Boolean)) return null;
  const names = `${IMPORT_FAILED} ${found.join(", ")}${more ? ` und ${more} weitere` : ""}.`;
  return !more && files.every((line) => UNREADABLE.test(line)) ? `${names} Das Format wird nicht unterstützt oder die Datei ist beschädigt.` : names;
}
