import { expect, it } from "vitest";
import { parseInline, parseMarkdown } from "./markdown";

const text = (value: string) => ({ type: "text", text: value });

it("reads bold, italic and code but leaves names and formulas alone", () => {
  expect(parseInline("Der **Titel** ist *rot* und `opacity`.")).toEqual([
    text("Der "), { type: "strong", children: [text("Titel")] }, text(" ist "), { type: "em", children: [text("rot")] }, text(" und "), { type: "code", text: "opacity" }, text("."),
  ]);
  for (const plain of ["snake_case_name", "2 * 3 * 4", "a*b*c", "**offen", "`offen", "* ", "", "__init__"]) {
    expect(parseInline(plain).map((token) => "text" in token ? token.text : "?").join("")).toBe(plain);
  }
});

it("nests emphasis and shows links with their address", () => {
  expect(parseInline("**ganz *wichtig***")[0]).toMatchObject({ type: "strong" });
  expect(parseInline("[Hilfe](https://example.com)")).toEqual([text("Hilfe (https://example.com)")]);
  expect(parseInline("[javascript](javascript:alert)")).toEqual([text("javascript (javascript:alert)")]);
});

it("splits headings, lists, quotes, code and paragraphs", () => {
  const blocks = parseMarkdown("## Plan\r\nErst lesen\ndann ändern\n\n3. Eins\n   weiter\n4. Zwei\n- Punkt\n> Zitat\n```json\n{\n  \"a\": 1\n}\n```\nEnde");
  expect(blocks.map((block) => block.type)).toEqual(["heading", "paragraph", "list", "list", "quote", "code", "paragraph"]);
  expect(blocks[1]).toEqual({ type: "paragraph", children: [text("Erst lesen\ndann ändern")] });
  expect(blocks[2]).toEqual({ type: "list", ordered: true, start: 3, items: [[text("Eins\nweiter")], [text("Zwei")]] });
  expect(blocks[5]).toEqual({ type: "code", text: "{\n  \"a\": 1\n}" });
});

it("handles unfinished code blocks and very long answers while streaming", () => {
  expect(parseMarkdown("```\nhalb")).toEqual([{ type: "code", text: "halb" }]);
  expect(parseMarkdown("")).toEqual([]);
  expect(parseMarkdown("```foo``` ist gut\nund weiter")).toEqual([{ type: "paragraph", children: [{ type: "code", text: "foo" }, text(" ist gut\nund weiter")] }]);
  const brackets = "[".repeat(200_000);
  expect(parseMarkdown(brackets)).toEqual([{ type: "paragraph", children: [text(brackets)] }]);
  const long = "Ein **fetter** Satz mit `code` und *mehr*.\n\n".repeat(3_000);
  const started = performance.now();
  expect(parseMarkdown(long)).toHaveLength(3_000);
  expect(performance.now() - started).toBeLessThan(2_000);
});

it("reads tables, also right after a sentence, and fills missing cells", () => {
  const blocks = parseMarkdown("So gehe ich vor:\n| Zeit | Bild |\n|:---|---:|\n| 0–4 s | **Titel**<br>groß |\n| 4–8 s |\n| a \\| b | Logo | zu viel |\nDanach exportiere ich.");
  expect(blocks.map((block) => block.type)).toEqual(["paragraph", "table", "paragraph"]);
  expect(blocks[1]).toEqual({
    type: "table", head: [[text("Zeit")], [text("Bild")]],
    rows: [[[text("0–4 s")], [{ type: "strong", children: [text("Titel")] }, text("\ngroß")]], [[text("4–8 s")], []], [[text("a | b")], [text("Logo")]]],
  });
});

it("leaves text with pipes alone when it is no table", () => {
  for (const plain of ["a | b", "| Zeit | Bild |", "| Zeit | Bild |\n|---|", "Eins | Zwei\nDrei | Vier", "|\n|", "Titel\n---"]) {
    expect(parseMarkdown(plain), plain).toEqual([{ type: "paragraph", children: [text(plain)] }]);
  }
});
