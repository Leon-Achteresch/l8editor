import { expect, it } from "vitest";
import { confirmDetails } from "./confirm-details";

function details(...steps: { id: string; params?: unknown }[]) {
  return confirmDetails("command_batch", { steps });
}

it("says only what the steps really do", () => {
  expect(details({ id: "layer.newText" }, { id: "file.saveCopy", params: { path: "D:/Projekt/kopie.ecproj" } })).toEqual({
    effects: ["Speichert auf deinem Rechner. Vorhandene Dateien können dabei ersetzt werden."], paths: ["D:/Projekt/kopie.ecproj"], unclear: false,
  });
  expect(details({ id: "edit.purgeUndo" }).effects).toEqual(["Löscht den Verlauf. „Rückgängig“ geht danach nicht mehr."]);
});

it("keeps the full warning and the exact values for steps it does not know", () => {
  const unknown = details({ id: "file.save" }, { id: "file.somethingNew" });
  expect(unknown.unclear).toBe(true);
  expect(unknown.effects).toHaveLength(2);
  expect(unknown.effects[1]).toContain("ein Skript ausführen");
});

it("warns about a file named in an otherwise free step and finds paths in packed parameters", () => {
  const steps = JSON.stringify([{ id: "color.adjust", params: JSON.stringify({ lut: "\\\\server\\looks\\a.cube" }) }]);
  const { effects, paths } = confirmDetails("command_batch", { steps });
  expect(paths).toEqual(["\\\\server\\looks\\a.cube"]);
  expect(effects[0]).toContain("über das Projekt hinausgehen");
});

it("does not let one known step hide what another one does", () => {
  const warned = (...steps: { id: string; params?: unknown }[]) => details(...steps).effects.some((effect) => effect.includes("über das Projekt hinausgehen"));
  expect(warned({ id: "prefs.get" }, { id: "color.adjust", params: { lut: "C:/looks/a.cube" } })).toBe(true);
  expect(warned({ id: "layer.create", params: { op: "shapesFromVector" } }, { id: "file.save" })).toBe(true);
  expect(warned({ id: "layer.newText" })).toBe(true);
  expect(warned({ id: "file.newCompFromSelection", params: { addToRenderQueue: true } })).toBe(true);
  expect(details({ id: "shortcuts.export", params: { path: "C:/k.json" } }).effects[0]).toContain("Speichert auf deinem Rechner");
  expect(confirmDetails("run_script", { code: "1" }).effects).toEqual(["Führt ein Skript oder Programm auf deinem Rechner aus."]);
});

it("tells the truth about the tools of the studio", () => {
  const generic = "über das Projekt hinausgehen";
  const style = confirmDetails("save_style", { name: "Warm", description: "Ruhig", instructions: "Creme" });
  expect(style).toMatchObject({ unclear: false, effects: ["Speichert den Look als Stil in l8editor. Dein Projekt bleibt, wie es ist."] });
  const film = confirmDetails("export_video", { name: "Reel" });
  expect(film.unclear).toBe(false);
  expect(film.effects).toEqual(["Schreibt das Video in den Ordner „Export“ neben dem Projekt. Vorhandene Dateien bleiben."]);
  for (const tool of ["save_project", "open_project", "run_script", "render_frame", "render_preview"]) expect(confirmDetails(tool, {}).effects.join(" "), tool).not.toContain(generic);
  expect(confirmDetails("batch", { steps: [{ command: "file.import", params: { paths: ["D:/a.mp4"] } }] })).toMatchObject({ unclear: false, paths: ["D:/a.mp4"] });
});
