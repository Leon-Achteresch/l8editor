import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import ts from "typescript";

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === "test" ? [] : sourceFiles(path);
    return /\.[cm]?[jt]sx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });
}

export function unusedUiSources(root) {
  const src = join(root, "src");
  const ui = join(src, "components", "ui") + sep;
  const files = sourceFiles(src);
  const byModule = new Map(files.map((path) => [path.replace(/\.[cm]?[jt]sx?$/, ""), path]));
  const pending = files.filter((path) => !path.startsWith(ui));
  const reached = new Set();
  while (pending.length) {
    const path = pending.pop();
    if (reached.has(path)) continue;
    reached.add(path);
    const source = readFileSync(path, "utf8");
    // A computed module path cannot be resolved statically: keep all examples
    // rather than risk omitting styles used by a dynamic component loader.
    if (/import\s*\(\s*[^\s"']/.test(source)) return { unused: [], files };
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      const base = fileName.startsWith("@/") ? join(src, fileName.slice(2))
        : fileName.startsWith(".") ? resolve(dirname(path), fileName) : null;
      if (!base) continue;
      const normalized = base.replace(/\.[cm]?[jt]sx?$/, "");
      const target = byModule.get(normalized) ?? byModule.get(join(normalized, "index"));
      if (target) pending.push(target);
    }
  }
  return { unused: files.filter((path) => path.startsWith(ui) && !reached.has(path)), files };
}

export function pruneUnusedUiStyles(root) {
  return {
    name: "tailwind-used-ui-sources",
    enforce: "pre",
    transform(code, id) {
      if (id !== join(root, "src", "App.css")) return;
      const { unused, files } = unusedUiSources(root);
      for (const path of files) this.addWatchFile(path);
      const exclusions = unused.map((path) => `@source not "./${relative(join(root, "src"), path).split(sep).join("/")}";`);
      return `${code}\n${exclusions.join("\n")}\n`;
    },
  };
}
