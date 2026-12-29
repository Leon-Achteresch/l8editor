import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { z } from "zod";

const CATALOG = "src-tauri/engine/crates/engine/presets/addons.json";
const catalogSchema = z.object({ addons: z.array(z.object({ id: z.string() })) });

it("ships exactly one moving preview for every add-on", () => {
  const { addons } = catalogSchema.parse(JSON.parse(readFileSync(CATALOG, "utf8")));
  expect(readdirSync("src/editor/addons/previews").sort()).toEqual(addons.map(({ id }) => `${id}.webp`).sort());
});
