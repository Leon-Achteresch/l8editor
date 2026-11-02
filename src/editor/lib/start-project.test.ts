import { expect, it, vi } from "vitest";
import { startProject } from "./start-project";

it("starts a project with a ready-to-edit main composition", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  expect(await startProject(execute)).toBe(true);
  expect(execute.mock.calls).toEqual([
    ["file.newProject", {}],
    ["comp.new", { name: "Hauptkomposition", width: 1920, height: 1080, frameRate: 30, duration: 5 }],
  ]);
});

it("preserves the current project when switching is cancelled", async () => {
  const execute = vi.fn().mockResolvedValue(false);
  expect(await startProject(execute)).toBe(false);
  expect(execute).toHaveBeenCalledExactlyOnceWith("file.newProject", {});
});

it("reports a failure to create the initial composition", async () => {
  const execute = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  expect(await startProject(execute)).toBe(false);
});
