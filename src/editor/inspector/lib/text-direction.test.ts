import { expect, it } from "vitest";
import { changeTextDocumentDirection, textDocumentDirection } from "./text-direction";
import { readTextDocumentDraft, textDocumentSchema } from "./text-document";

it("reads native defaults, paragraph overrides and mixed directions", () => {
  expect(textDocumentDirection({ text: "" })).toBe("Ltr");
  expect(textDocumentDirection({ text: "שלום", direction: "Rtl", paragraphs: [] })).toBe("Rtl");
  expect(textDocumentDirection({ text: "שלום\r\nHello", direction: "Ltr", paragraphs: [{ direction: "Rtl" }] })).toBe("Rtl");
  expect(textDocumentDirection({ text: "שלום\nHello", direction: "Rtl", paragraphs: [{ direction: "Rtl" }, {}] })).toBe("Mixed");
  expect(textDocumentDirection({ text: "One paragraph", paragraphs: [{ direction: "Ltr" }, { direction: "Rtl" }] })).toBe("Ltr");
});

it.each(["Ltr", "Rtl"])("sets %s on every paragraph while preserving the full document", (direction) => {
  const document = { text: "שלום (L8)!\nHello — 123", font: "Inter", style: "Italic", fill: [1, 0, 0, 1], direction: "Ltr", runs: [{ len: 4, style: { faux_bold: true } }], paragraphs: [{ direction: "Ltr", justify: "Center", indent_first: 12 }, { direction: "Rtl", justify: "Right", space_after: 8 }], custom: { preserve: true } };
  const draft = JSON.stringify(document);
  expect(JSON.parse(changeTextDocumentDirection(draft, direction))).toEqual({ ...document, direction, paragraphs: document.paragraphs.map((paragraph) => ({ ...paragraph, direction })) });
  expect(JSON.stringify(document)).toBe(draft);
});

it("retains uniform documents and invalid intermediate sizes without inventing paragraph overrides", () => {
  expect(JSON.parse(changeTextDocumentDirection('{"text":"","size":""}', "Rtl"))).toEqual({ text: "", size: "", direction: "Rtl" });
  expect(JSON.parse(changeTextDocumentDirection('{"text":"Title","paragraphs":[]}', "Ltr"))).toEqual({ text: "Title", direction: "Ltr", paragraphs: [] });
});

it("rejects invalid serialized directions at the draft/save boundary without replacing them", () => {
  for (const document of [{ text: "Title", direction: "rtl" }, { text: "Title", paragraphs: [{ direction: "auto" }] }]) {
    const draft = JSON.stringify(document);
    expect(readTextDocumentDraft(draft)).toBeNull();
    expect(textDocumentSchema.safeParse(document).success).toBe(false);
    expect(changeTextDocumentDirection(draft, "Ltr")).toBe(draft);
  }
  for (const choice of ["Mixed", "rtl", "auto", ""]) {
    expect(changeTextDocumentDirection('{"text":"Title"}', choice)).toBe('{"text":"Title"}');
  }
});
