import { describe, expect, it } from "vitest";
import { svgDocument, toXhtml } from "./markup";
import { shownCharacters } from "./shown-characters";

describe("html markup", () => {
  it("turns everyday html into valid xhtml", () => {
    expect(toXhtml("A & B<br>C&nbsp;&auml;&unbekannt;")).toBe("A &amp; B<br/>C\u00a0ä&amp;unbekannt;");
    expect(toXhtml("<img src=\"a?x=1&y=2\">")).toBe("<img decoding=\"sync\" src=\"a?x=1&amp;y=2\"/>");
    expect(toXhtml("<svg viewBox=\"0 0 1 1\"></svg>")).toContain("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox");
    expect(toXhtml("a &lt; b &#8364;")).toBe("a &lt; b &#8364;");
    expect(() => toXhtml("<link rel=\"preconnect\">")).toThrow("<link>");
    expect(() => toXhtml("<video src=\"a\"></video>")).toThrow("kit.video");
  });

  it("decodes every named entity and keeps markup characters escaped", () => {
    expect(toXhtml("CAF&Eacute; &ouml; &euro; &hellip; &starf; &Lstrok;")).toBe("CAFÉ ö € … ★ Ł");
    expect(toXhtml("&LT;b&GT; &AMP; &lt; &semi; &notit;")).toBe("&lt;b&gt; &amp; &lt; ; &amp;notit;");
  });

  it("draws at any scale with the same layout size", () => {
    const { source, faces } = svgDocument("x", "@font-face{font-family:\"Inter\";font-weight:400;src:url(a)}", 100, 50, 200, 100);
    expect(source).toContain("width:100px;height:50px;transform:scale(2,2)");
    expect(faces).toBe(1);
  });

  it("knows every character a markup can show", () => {
    const shown = shownCharacters(toXhtml("<p style=\"text-transform:uppercase\" data-x=\"Ω\">Café &#9733; &#x2713; &times; &#99999999;</p><style>p::after{content:\"\\2192 ž\"}</style>"));
    expect([..."éÉ★✓×Ωω→žŽ"].filter((character) => !shown.has(character))).toEqual([]);
  });
});
