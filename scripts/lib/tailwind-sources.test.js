import { afterEach, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { unusedUiSources } from "./tailwind-sources.mjs";

const roots = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

function fixture(sources) {
  const root = mkdtempSync(join(tmpdir(), "l8-tailwind-sources-"));
  roots.push(root);
  for (const [path, source] of Object.entries(sources)) {
    const target = join(root, "src", path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, source);
  }
  return root;
}

it("keeps directly and transitively imported controls while excluding unused examples", () => {
  const root = fixture({
    "main.tsx": 'import { Select } from "@/components/ui/select";',
    "components/ui/select.tsx": 'import { Button } from "./button"; export { Button };',
    "components/ui/button.tsx": "export const Button = 'button';",
    "components/ui/field.tsx": "export const Field = 'text-muted-foreground';",
  });
  expect(unusedUiSources(root).unused).toEqual([join(root, "src/components/ui/field.tsx")]);
});

it("keeps controls used by lazy routes, barrel exports, and explicit extensions", () => {
  const root = fixture({
    "main.tsx": 'const route = () => import("./route");',
    "route.tsx": 'export { Select } from "./components/ui/controls/index.ts";',
    "components/ui/controls/index.ts": 'export { Select } from "../select.tsx";',
    "components/ui/select.tsx": "export const Select = 'trigger';",
  });
  expect(unusedUiSources(root).unused).toEqual([]);
});

it("does not keep a production style solely because a test imports its example", () => {
  const root = fixture({
    "main.tsx": "export const app = 'editor';",
    "field.test.tsx": 'import "./components/ui/field";',
    "components/ui/field.tsx": "export const Field = 'text-muted-foreground';",
  });
  expect(unusedUiSources(root).unused).toHaveLength(1);
});

it("keeps all control styles when a computed import makes reachability unknown", () => {
  const root = fixture({
    "main.tsx": "const load = (path) => import(path);",
    "components/ui/field.tsx": "export const Field = 'field';",
  });
  expect(unusedUiSources(root).unused).toEqual([]);
});
