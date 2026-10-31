import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const encode = async (path, mime) => `data:${mime};base64,${(await readFile(new URL(path, root))).toString("base64")}`;
const sources = {
  FONT_LICENSE: await read("node_modules/@fontsource-variable/geist/LICENSE"),
  FONT: (await readFile(new URL("node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2", root))).toString("base64"),
  TOKENS: await read("src/brand/tokens.css"),
  CONTROLS: await read("src/brand/controls.css"),
  REFERENCE_CSS: await read("design/reference.css"),
  REFERENCE_SCRIPT: await read("design/reference.js"),
  LOGO: await read("public/brand/l8-editor.svg"),
  EDITOR_DARK: await encode("design/assets/editor-dark.png", "image/png"),
  EDITOR_LIGHT: await encode("design/assets/editor-light.png", "image/png"),
};
const template = await read("design/reference-template.html");
const html = template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
  if (!(key in sources)) throw new Error(`Unknown design reference source: ${key}`);
  return sources[key];
});
const destination = new URL("design/brand-system.html", root);
await writeFile(destination, html);
console.log(`Design system generated: ${fileURLToPath(destination)}`);

if (process.argv.includes("--preview")) {
  const previewSources = {
    ...sources,
    EDITOR_DARK: fileURLToPath(new URL("design/assets/editor-dark.png", root)),
    EDITOR_LIGHT: fileURLToPath(new URL("design/assets/editor-light.png", root)),
  };
  const preview = template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => previewSources[key]);
  await writeFile(new URL("design/preview.html", root), preview);
}
