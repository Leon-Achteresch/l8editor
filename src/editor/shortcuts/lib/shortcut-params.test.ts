import { expect, it } from "vitest";
import { shortcutParams } from "./shortcut-params";

it.each([
  ["file.import", "/clip.mov", { paths: ["/clip.mov"], addToComp: true }],
  ["file.open", "/project.l8", { path: "/project.l8" }],
  ["layer.rename", "Title", { name: "Title" }],
  ["time.set", "00:02:00", { timecode: "00:02:00" }],
  ["layer.new", "", {}],
  ["layer.new", '{"name":"Title"}', { name: "Title" }],
])("converts %s input to command parameters", (command, value, expected) => {
  expect(shortcutParams(command, value)).toEqual(expected);
});

it("rejects malformed parameters instead of executing them", () => {
  expect(() => shortcutParams("layer.new", "invalid")).toThrow();
  expect(() => shortcutParams("layer.new", "[]")).toThrow();
});
