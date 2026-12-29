const UNKNOWN_NAME = /ReferenceError: (.+) is not defined/;
const LINE = /at line (\d+)/;

export function expressionErrorText(error: string) {
  const name = UNKNOWN_NAME.exec(error)?.[1];
  const line = LINE.exec(error)?.[1];
  const place = line ? ` in Zeile ${line}` : "";
  if (name) return `„${name}“ ist nicht bekannt${place}. Schreibweise prüfen.`;
  if (error.includes("SyntaxError")) return `Tippfehler oder fehlende Klammer${place}.`;
  return error;
}
