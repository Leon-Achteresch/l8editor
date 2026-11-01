import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MotionPresets } from "./MotionPresets";
import type { PropertyContext, PropertyGroup } from "../types/properties";

const context: PropertyContext = { comp: 1, layer: 2, time: 0, duration: 5, frameRate: 30, start: 0, stretch: 100, busy: false, execute: vi.fn() };
const opacity = { path: "transform/opacity", uid: 1, name: "Opacity", type: "scalar", value: 100, keys: [] };
const tree: PropertyGroup = { path: "", uid: 0, name: "Layer", children: [opacity] };

it("adds an undoable fade and confirms success", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<MotionPresets tree={tree} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Einblenden" }));
  expect(execute).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][0]).toBe("engine.batch");
  expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("Animation hinzugefügt"));
});

it("does not execute over existing keys and gives a useful explanation", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  render(<MotionPresets tree={{ ...tree, children: [{ ...opacity, keys: [{ time: 0, value: 25, in: "Linear", out: "Linear" }] }] }} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Einblenden" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("Vorhandene Keyframes"));
  expect(execute).not.toHaveBeenCalled();
});
