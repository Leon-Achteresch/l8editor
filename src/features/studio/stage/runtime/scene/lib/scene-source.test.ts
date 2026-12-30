import { describe, expect, it } from "vitest";
import { compileScene } from "./compile-scene";
import { describeProblem, SceneProblem } from "./scene-problem";
import { sceneSource } from "./scene-source";

const run = async (code: string) => (await compileScene(code))({} as never);
const problemOf = async (code: string) => run(code).then(() => null, describeProblem);

describe("scene source", () => {
  it("runs named, arrow and async scenes with helpers around them", async () => {
    expect(await run("const a = 2;\nexport default function scene() { return a * b(); }\nfunction b() { return 21; }")).toBe(42);
    expect(await run("export default () => 7;")).toBe(7);
    expect(await run("export const x = 3;\nexport default async function film() { return x; }")).toBe(3);
  });

  it("reports the line of the author for runtime errors", async () => {
    expect(await problemOf("export default function scene() {\n  const a = 1;\n  return a.b.c;\n}")).toMatchObject({ line: 3 });
    expect(await problemOf("export default async function scene() {\n  await null;\n\n  throw new Error(\"Halt\");\n}")).toEqual({ message: "Halt", line: 4 });
    expect(await problemOf("export default function scene() {\n  tippfehler = 1;\n}")).toMatchObject({ line: 2, message: expect.stringContaining("tippfehler") });
  });

  it("points at imports and missing entries", () => {
    expect(() => sceneSource("\nimport x from \"three\";\nexport default function scene() {}")).toThrow(SceneProblem);
    try { sceneSource("\nimport x from \"three\";\nexport default function scene() {}"); } catch (error) { expect(describeProblem(error)).toMatchObject({ line: 2 }); }
    expect(() => sceneSource("function scene() {}")).toThrow("Hauptfunktion");
  });
});
