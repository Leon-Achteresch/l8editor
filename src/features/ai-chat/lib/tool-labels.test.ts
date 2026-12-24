import { expect, it } from "vitest";
import { confirmSteps, toolDetail, toolLabel } from "./tool-labels";

const ids = (input: unknown) => confirmSteps("command_run", input).map((step) => step.id);

it("names every command the app would run, however the call is written", () => {
  const steps = [{ command: "roto.model.download" }, { id: "comp.new" }];
  expect(ids({ id: "file.save", params: {} })).toEqual(["file.save"]);
  expect(ids({ command: null, id: "file.save" })).toEqual(["file.save"]);
  expect(ids({ steps })).toEqual(["roto.model.download", "comp.new"]);
  expect(ids({ steps: JSON.stringify(steps) })).toEqual(["roto.model.download", "comp.new"]);
  expect(ids({ id: "engine.batch", params: JSON.stringify({ steps }) })).toEqual(["roto.model.download", "comp.new"]);
  expect(ids({ id: "file.save", steps: [{ id: "layer.newText" }] })).toEqual(["file.save", "layer.newText"]);
});

it("ignores a command name hidden in the prototype of a call", () => {
  const hidden = { command: "layer.select" };
  expect(ids(Object.setPrototypeOf({ id: "file.saveAs" }, hidden))).toEqual(["file.saveAs"]);
  expect(ids({ steps: [Object.setPrototypeOf({ id: "file.saveAs" }, hidden)] })).toEqual(["file.saveAs"]);
  expect(ids(Object.setPrototypeOf({}, hidden))).toEqual(["command_run"]);
});

it("says in German how a layer is flipped, also inside a batch", () => {
  const flip = (op: string) => ({ id: "layer.transform", params: { op } });
  expect(toolDetail(flip("flipH"))).toBe("Horizontal spiegeln");
  expect(toolDetail({ id: "layer.transform", params: JSON.stringify({ op: "flipV" }) })).toBe("Vertikal spiegeln");
  expect(toolDetail({ steps: [flip("flipH"), flip("fit")] })).toBe("Horizontal spiegeln, Ebene ausrichten oder einpassen");
  expect(toolDetail({ id: "layer.transform" })).toBe("Ebene ausrichten oder einpassen");
});

it("shows names it does not know as they are", () => {
  for (const id of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) {
    expect(toolDetail({ id }), id).toBe(id);
    expect(toolLabel(id), id).toBe(id);
  }
});

it("names every command inside a batch", () => {
  const steps = [{ command: "file.save" }];
  expect(ids(JSON.parse('{"id":"comp.new","__proto__":{"command":"layer.select"}}'))).toEqual(["comp.new"]);
  expect(ids({ id: "engine.batch", params: { steps: JSON.stringify(steps) } })).toEqual(["file.save"]);
  expect(ids({ steps: [{ id: "engine.batch", params: { steps } }] })).toEqual(["file.save"]);
});

it("finds a different command among many equal ones, however it is written", () => {
  const steps = Array.from({ length: 23 }, () => ({ id: "file.import" }));
  const save = [{ id: "file.saveAs" }];
  const others = [
    { command: "file.saveAs", id: "file.import" },
    { command: null, id: "file.saveAs" },
    { id: "engine.batch", params: { steps: save } },
    { id: "engine.batch", params: JSON.stringify({ steps: JSON.stringify(save) }) },
    { id: "engine.batch", params: { steps: [{ id: "engine.batch", params: { steps: save } }] } },
    JSON.parse('{"id":"file.saveAs","__proto__":{"command":"file.import"}}'),
  ];
  for (const other of others) {
    const list = [...steps.slice(0, 11), other, ...steps.slice(11)];
    for (const input of [{ steps: list }, { steps: JSON.stringify(list) }]) {
      expect(confirmSteps("command_batch", input).map((step) => `${step.count} ${step.id}`), JSON.stringify(other)).toEqual(["23 file.import", "1 file.saveAs"]);
    }
  }
});

it("names the tool itself for calls without a command", () => {
  for (const input of [null, "x", {}, { path: "a.png" }, { steps: "kein JSON" }]) expect(ids(input)).toEqual(["command_run"]);
  expect(ids({ id: "engine.batch", params: "kaputt" })).toEqual(["engine.batch"]);
});

it("counts repeated commands and never merges different ones, even with the same name", () => {
  const files = Array.from({ length: 24 }, (_, index) => ({ id: "file.import", params: { paths: [`C:/clips/${index}.mp4`] } }));
  expect(confirmSteps("command_batch", { steps: [...files, { id: "file.save" }, { id: "x.one" }, { id: "x.two" }] })).toEqual([
    { id: "file.import", label: "Dateien importieren", count: 24 },
    { id: "file.save", label: "Projekt speichern", count: 1 },
    { id: "x.one", label: "x.one", count: 1 },
    { id: "x.two", label: "x.two", count: 1 },
  ]);
  for (const twin of ["layer.setText ", "layer.settext", "layer.setT\u0435xt"]) {
    expect(confirmSteps("batch", { steps: [{ command: "layer.setText" }, { command: twin }] }).map((step) => step.count), twin).toEqual([1, 1]);
  }
  expect(confirmSteps("save_project", {})).toEqual([{ id: "save_project", label: "Projekt speichern", count: 1 }]);
});
