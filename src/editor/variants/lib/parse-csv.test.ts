import { expect, it } from "vitest";
import { parseCsv } from "./parse-csv";

it("reads quoted fields, escaped quotes, line breaks and a byte-order mark", () => {
  const table = parseCsv('﻿id,Titel\r\na,"Hallo, ""Welt"""\r\nb,"Zwei\nZeilen"\r\n');
  expect(table).toEqual({ headers: ["id", "Titel"], rows: [["a", 'Hallo, "Welt"'], ["b", "Zwei\nZeilen"]] });
});

it("detects semicolons, skips empty lines and fills missing cells", () => {
  expect(parseCsv("id;Titel;Ort\n\na;Eins\n")).toEqual({ headers: ["id", "Titel", "Ort"], rows: [["a", "Eins", ""]] });
});

it("rejects empty files, missing and duplicate headers and open quotes", () => {
  expect(() => parseCsv("")).toThrow("leer");
  expect(() => parseCsv("id,\na,b")).toThrow("Überschrift");
  expect(() => parseCsv("id,ID\na,b")).toThrow("eindeutig");
  expect(() => parseCsv('id\n"a')).toThrow("Anführungszeichen");
});
