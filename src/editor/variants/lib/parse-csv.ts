import type { CsvTable } from "../types/csv-table";

export const ID_COLUMN = "id";
const BYTE_ORDER_MARK = "﻿";

function delimiterOf(text: string) {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const semicolons = firstLine.split(";").length;
  const commas = firstLine.split(",").length;
  return semicolons > commas ? ";" : ",";
}

function records(text: string, delimiter: string) {
  const result: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[index + 1] === '"') { field += '"'; index++; }
      else quoted = false;
      continue;
    }
    if (char === '"' && field === "") quoted = true;
    else if (char === delimiter) { record.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      record.push(field);
      result.push(record);
      record = [];
      field = "";
    } else field += char;
  }
  if (quoted) throw new Error("Die CSV enthält ein nicht geschlossenes Anführungszeichen.");
  if (field !== "" || record.length > 0) { record.push(field); result.push(record); }
  return result.filter(row => row.some(cell => cell.trim() !== ""));
}

export function parseCsv(source: string): CsvTable {
  const text = source.startsWith(BYTE_ORDER_MARK) ? source.slice(1) : source;
  const [headerRow, ...rows] = records(text, delimiterOf(text));
  if (!headerRow) throw new Error("Die CSV ist leer.");
  const headers = headerRow.map(header => header.trim());
  if (headers.some(header => header === "")) throw new Error("Jede Spalte braucht eine Überschrift.");
  if (new Set(headers.map(header => header.toLowerCase())).size !== headers.length) throw new Error("Spaltenüberschriften müssen eindeutig sein.");
  return { headers, rows: rows.map(row => headers.map((_, column) => row[column] ?? "")) };
}
