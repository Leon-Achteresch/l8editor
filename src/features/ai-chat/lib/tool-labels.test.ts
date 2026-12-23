import { expect, it } from "vitest";
import { commandNames } from "./tool-labels";

it("names every command the app would run, however the call is written", () => {
  const steps = [{ command: "roto.model.download" }, { id: "comp.new" }];
  expect(commandNames({ id: "file.save", params: {} })).toBe("file.save");
  expect(commandNames({ command: null, id: "file.save" })).toBe("file.save");
  expect(commandNames({ steps })).toBe("roto.model.download, comp.new");
  expect(commandNames({ steps: JSON.stringify(steps) })).toBe("roto.model.download, comp.new");
  expect(commandNames({ id: "engine.batch", params: JSON.stringify({ steps }) })).toBe("roto.model.download, comp.new");
  expect(commandNames({ id: "file.save", steps: [{ id: "layer.newText" }] })).toBe("file.save, layer.newText");
});

it("stays silent for calls without a command", () => {
  for (const input of [null, "x", {}, { path: "a.png" }, { steps: "kein JSON" }]) expect(commandNames(input)).toBeNull();
  expect(commandNames({ id: "engine.batch", params: "kaputt" })).toBe("engine.batch");
});
