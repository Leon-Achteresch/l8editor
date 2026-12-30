import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const ONLY_WHILE_SHOWN = new Set([
  "components/glossary/glossary-demo.css",
  "features/guide/guide.css",
  "features/shell/app-shell.css",
  "features/studio/chat/studio-run-status.css",
  "features/studio/shell/studio-sidebar.css",
]);

function styleSheets(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? styleSheets(path) : entry.name.endsWith(".css") ? [path] : [];
  });
}

it("lets nothing on screen move forever, because that keeps the graphics process busy in an idle app", () => {
  const root = join(import.meta.dirname, "..");
  const endless = styleSheets(root).filter((path) => /\binfinite\b/.test(readFileSync(path, "utf8")))
    .map((path) => path.slice(root.length + 1).replaceAll("\\", "/"));
  expect(endless.filter((path) => !ONLY_WHILE_SHOWN.has(path))).toEqual([]);
});
