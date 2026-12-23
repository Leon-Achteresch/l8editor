import { afterEach, expect, it } from "vitest";
import { privateCopy } from "./capture-document";
import { captureStyles } from "./capture-styles";
import { createRedactor } from "./redact";

afterEach(() => { document.body.replaceChildren(); document.head.replaceChildren(); });

it("copies the interface without media, project texts, chats and typed words", () => {
  document.body.innerHTML = `
    <header>Hochzeit Meier.ecproj</header>
    <canvas class="viewer" width="10" height="10"></canvas><img src="data:image/png;base64,GEHEIM" alt="x"><video src="C:/Users/erika/a.mp4"></video>
    <i style="color:red;background-image:url('data:image/png;base64,GEHEIM')"></i>
    <input id="name"><input id="size"><textarea></textarea>
    <aside class="ai-chat"><p>Privates Gespräch</p></aside><script>geheim()</script>`;
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")) field.value = field.id === "size" ? "120 px" : "Unser Text von Anna";
  const copy = privateCopy(document.documentElement, createRedactor({ userName: "erika", privateWords: ["Hochzeit Meier"] }));
  const html = copy.outerHTML;
  expect(html).not.toMatch(/GEHEIM|Hochzeit|erika|Anna|Unser Text|Privates|geheim|<canvas|<img|<video|<script/);
  expect(html).toContain("[Projektinhalt].ecproj");
  expect(html).toContain("120 px");
  expect(copy.querySelector(".viewer")?.tagName).toBe("DIV");
  expect(copy.querySelector(".ai-chat")?.childElementCount).toBe(0);
  expect(document.querySelector("canvas")).toBeTruthy();
});

it("drops characters a picture file cannot hold", () => {
  document.body.textContent = "vor\u0000\u0008nach 🎬";
  expect(privateCopy(document.documentElement, (text) => text).textContent).toContain("vornach 🎬");
});

it("keeps the look but no fonts from outside and no running animation", () => {
  const style = document.createElement("style");
  style.textContent = ":root { --a: 1px; } @font-face { font-family: X; src: url(x.woff2); } :root.dark .b { color: red; }";
  document.head.append(style);
  const css = captureStyles();
  expect(css).toContain(":is(:root,html) {");
  expect(css).toContain(":is(:root,html).dark .b");
  expect(css).not.toContain("font-face");
  expect(css).toContain("animation:none!important");
});
