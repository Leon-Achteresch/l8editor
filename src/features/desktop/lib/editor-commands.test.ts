import { expect, it, vi } from "vitest";
import { dispatchDesktopCommand, registerDesktopCommands } from "./editor-commands";

it("routes native undo and redo to the registered editor", () => {
  const execute = vi.fn();
  const unregister = registerDesktopCommands(execute);
  expect(dispatchDesktopCommand("edit.undo")).toBe(true);
  expect(dispatchDesktopCommand("edit.redo")).toBe(true);
  expect(execute.mock.calls).toEqual([["edit.undo", {}], ["edit.redo", {}]]);
  expect(dispatchDesktopCommand("unsupported")).toBe(false);
  unregister();
});

it("preserves the order of native commands while the editor is hidden or initializing", () => {
  const before = window.location.hash;
  try {
    dispatchDesktopCommand("file.open", { path: "/tmp/qa-project.ecproj" });
    dispatchDesktopCommand("file.save");
    dispatchDesktopCommand("edit.undo");
    expect(window.location.hash).toBe("#/");
    const execute = vi.fn();
    const unregister = registerDesktopCommands(execute);
    try { expect(execute.mock.calls).toEqual([["file.open", { path: "/tmp/qa-project.ecproj" }], ["file.save", {}], ["edit.undo", {}]]); }
    finally { unregister(); }
  } finally { window.location.hash = before; }
});
