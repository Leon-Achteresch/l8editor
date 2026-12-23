import { expect, it } from "vitest";
import { commandNames, toolDetail, toolLabel } from "./tool-labels";

it("names every command the app would run, however the call is written", () => {
  const steps = [{ command: "roto.model.download" }, { id: "comp.new" }];
  expect(commandNames({ id: "file.save", params: {} })).toBe("file.save");
  expect(commandNames({ command: null, id: "file.save" })).toBe("file.save");
  expect(commandNames({ steps })).toBe("roto.model.download, comp.new");
  expect(commandNames({ steps: JSON.stringify(steps) })).toBe("roto.model.download, comp.new");
  expect(commandNames({ id: "engine.batch", params: JSON.stringify({ steps }) })).toBe("roto.model.download, comp.new");
  expect(commandNames({ id: "file.save", steps: [{ id: "layer.newText" }] })).toBe("file.save, layer.newText");
});

it("ignores a command name hidden in the prototype of a call", () => {
  const hidden = { command: "layer.select" };
  expect(commandNames(Object.setPrototypeOf({ id: "file.saveAs" }, hidden))).toBe("file.saveAs");
  expect(commandNames({ steps: [Object.setPrototypeOf({ id: "file.saveAs" }, hidden)] })).toBe("file.saveAs");
  expect(commandNames(Object.setPrototypeOf({}, hidden))).toBeNull();
});

it("shows names it does not know as they are", () => {
  for (const id of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) {
    expect(toolDetail({ id }), id).toBe(id);
    expect(toolLabel(id), id).toBe(id);
  }
});

it("names every command inside a batch", () => {
  const steps = [{ command: "file.save" }];
  expect(commandNames(JSON.parse('{"id":"comp.new","__proto__":{"command":"layer.select"}}'))).toBe("comp.new");
  expect(commandNames({ id: "engine.batch", params: { steps: JSON.stringify(steps) } })).toBe("file.save");
  expect(commandNames({ steps: [{ id: "engine.batch", params: { steps } }] })).toBe("file.save");
});

it("stays silent for calls without a command", () => {
  for (const input of [null, "x", {}, { path: "a.png" }, { steps: "kein JSON" }]) expect(commandNames(input)).toBeNull();
  expect(commandNames({ id: "engine.batch", params: "kaputt" })).toBe("engine.batch");
});
