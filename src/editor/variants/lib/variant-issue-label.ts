import type { VariantIssue } from "../types/variants";

const LABELS: Record<string, string> = {
  "id-missing": "ID fehlt",
  "id-invalid": "ID nur aus Buchstaben, Ziffern, Leerzeichen, - _ .",
  "id-duplicate": "ID doppelt",
  "output-exists": "Zieldatei existiert",
  "comp-exists": "Variante existiert schon",
  "value-invalid": "Wert passt nicht",
  "text-overflow": "Text läuft über",
  "text-wide": "Text breiter als Bild",
  "id-column-missing": "Spalte „id“ fehlt",
  "folder-invalid": "Zielordner wählen",
  "rows-empty": "Keine Zeilen",
  "rows-too-many": "Höchstens 50 Zeilen",
  "template-empty": "Vorlage hat keine Essential-Graphics-Felder",
  "column-unsupported": "Feldtyp nicht unterstützt",
  "column-ambiguous": "Feldname mehrdeutig",
};

export function variantIssueLabel(issue: VariantIssue) {
  const label = LABELS[issue.code] ?? issue.code;
  return issue.column ? `${issue.column}: ${label}` : label;
}
