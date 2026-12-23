import { expect, it } from "vitest";
import { visibleText } from "./visible-text";

it("shows characters that are invisible or turn the reading direction", () => {
  expect(visibleText("\\\\nas\\a\u202Egnp.b\u200B\u00A0c\u{E0041}\u3164\t")).toBe("\\\\nas\\a[U+202E]gnp.b[U+200B][U+00A0]c[U+E0041][U+3164][U+0009]");
});

it("leaves ordinary names as they are", () => {
  for (const name of ["\\\\nas\\Größe & Maß (50%) #1", "//nas/曲／歌手", "\\\\nas\\العربية\\שלום", "\\\\nas\\🎬 Film"]) expect(visibleText(name)).toBe(name);
});
