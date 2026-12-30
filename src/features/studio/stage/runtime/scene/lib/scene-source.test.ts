import { describe, expect, it } from "vitest";
import { compileScene } from "./compile-scene";
import { forwardConsole } from "./forward-console";
import { describeProblem } from "./scene-problem";
import { sceneSource } from "./scene-source";

const run = async (code: string) => (await compileScene(code, console))({} as never);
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

  it("finds the line without a file name in the stack, as in WebKit", () => {
    const thrown = (message: string, line: number) => Object.assign(new Error(message), { line, stack: "@\nscene@" });
    expect(describeProblem(thrown("Halt", 6))).toEqual({ message: "Halt", line: 6 });
    expect(describeProblem(thrown("kit.txt gibt es nicht. Vorhanden: text.", 104_000), "a\nkit.txt()")).toMatchObject({ line: 2 });
    expect(describeProblem(thrown("Halt", 104_000), "a\nkit.txt()")).toEqual({ message: "Halt" });
    const refused = Object.assign(new Error("<link> geht in Szenen nicht."), { line: 12, stack: "@l8scene://localhost/:12:9\nscene@" });
    expect(describeProblem(refused, "a\nb\ncreateElement(\"link\")")).toMatchObject({ line: 3 });
  });

  it("points at imports and missing entries", async () => {
    expect(await problemOf("\nimport x from \"three\";\nexport default function scene() {}")).toMatchObject({ line: 2, message: expect.stringContaining("import gibt es hier nicht") });
    expect(await problemOf("export const a = 1;\nimport { b } from \"three\";\nexport default function scene() {}")).toMatchObject({ line: 2 });
    expect(() => sceneSource("function scene() {}")).toThrow("Hauptfunktion");
  });

  it("leaves code shown inside a text alone", async () => {
    const shown = "\nimport { render } from \"app\";\nexport const x = 1;";
    expect(await run(`export default function scene() {\n  return \`${shown}\`;\n}`)).toBe(shown);
  });

  it("forwards only lines of the scene and of three.js", async () => {
    const lines: string[] = [];
    const scope: Pick<Console, "log" | "info" | "warn" | "error"> = { log() {}, info() {}, warn() {}, error() {} };
    const sceneConsole = forwardConsole(scope, (line) => lines.push(line));
    scope.warn("IPC custom protocol failed, Tauri will now use the postMessage interface instead");
    scope.error("THREE.WebGLProgram: Shader Error 0");
    const scene = await compileScene("export default function scene() {\n  console.log(\"hallo\", { a: 1.23456 });\n}", sceneConsole);
    scene({} as never);
    expect(lines).toEqual(["Fehler: THREE.WebGLProgram: Shader Error 0", "hallo {\"a\":1.235}"]);
  });
});
