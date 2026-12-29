import { existsSync, readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { z } from "zod";

const PRESETS = "src-tauri/engine/crates/engine/presets";
const PREVIEWS = "src/editor/effects/previews";
const fileSchema = z.object({ presets: z.array(z.object({ id: z.string() })) });
const ids = ["motion", "looks"].flatMap((name) => fileSchema.parse(JSON.parse(readFileSync(`${PRESETS}/${name}.json`, "utf8"))).presets.map(({ id }) => id));

it("ships exactly one preview for every animation and look", () => {
  expect(existsSync(PREVIEWS)).toBe(true);
  expect(readdirSync(PREVIEWS).sort()).toEqual([...ids.map((id) => `${id}.webp`), "posters.json"].sort());
});
