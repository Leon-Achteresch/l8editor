import { readTextDocumentDraft, textDirectionSchema } from "./text-document";
import type { TextDirectionChoice, TextDocumentDraft } from "../types/text-document";

export function textDocumentDirection(document: TextDocumentDraft): TextDirectionChoice {
  if (!document.paragraphs?.length) return document.direction ?? "Ltr";
  // Match native TextDoc::paras: ignore surplus entries; missing entries repeat the last.
  // Each serialized ParaStyle defaults to Ltr independently of the document's base.
  const count = document.text.split(/\r\n|\r|\n/u).length;
  const first = document.paragraphs[0].direction ?? "Ltr";
  return document.paragraphs.slice(0, count).some((paragraph) => (paragraph.direction ?? "Ltr") !== first) ? "Mixed" : first;
}

export function changeTextDocumentDirection(draft: string, value: string): string {
  const document = readTextDocumentDraft(draft);
  const direction = textDirectionSchema.safeParse(value);
  if (!document || !direction.success) return draft;
  return JSON.stringify({
    ...document,
    direction: direction.data,
    ...(document.paragraphs && { paragraphs: document.paragraphs.map((paragraph) => ({ ...paragraph, direction: direction.data })) }),
  });
}
