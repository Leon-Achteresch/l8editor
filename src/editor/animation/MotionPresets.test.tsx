import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MotionPresets } from "./MotionPresets";
import type { PropertyContext, PropertyGroup } from "../inspector/types/properties";

const context: PropertyContext = { comp: 1, layer: 2, time: 0, duration: 5, frameRate: 30, start: 0, stretch: 100, busy: false, execute: vi.fn() };
const opacity = { path: "transform/opacity", uid: 1, name: "Opacity", type: "scalar", value: 100, keys: [] };
const tree: PropertyGroup = { path: "", uid: 0, name: "Layer", children: [opacity] };

it("browses motion without editing and applies an undoable fade", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<MotionPresets tree={tree} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Sanft" }));
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Animation anwenden" }));
  expect(execute).toHaveBeenCalledOnce();
  expect(execute.mock.calls[0][0]).toBe("engine.batch");
  expect(await screen.findByRole("status")).toHaveProperty("textContent", expect.stringContaining("Animation hinzugefügt"));
});

it("applies the chosen duration and exit direction", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<MotionPresets tree={tree} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Ausblenden" }));
  await user.click(screen.getByRole("button", { name: "1 s" }));
  await user.click(screen.getByRole("button", { name: "Animation anwenden" }));
  expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ steps: expect.arrayContaining([
    { command: "prop.addKey", params: { comp: 1, layer: 2, timeBase: "comp", path: "transform/opacity", time: 0, value: 100 } },
    { command: "prop.addKey", params: { comp: 1, layer: 2, timeBase: "comp", path: "transform/opacity", time: 1, value: 0 } },
  ]) }));
});

it("applies a preset directly on double-click", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<MotionPresets tree={tree} context={{ ...context, execute }} />);
  await user.dblClick(screen.getByRole("button", { name: "Sanft" }));
  expect(execute).toHaveBeenCalledOnce();
});

it("does not execute over existing keys and gives a useful explanation", async () => {
  const user = userEvent.setup();
  const execute = vi.fn();
  render(<MotionPresets tree={{ ...tree, children: [{ ...opacity, keys: [{ time: 0, value: 25, in: "Linear", out: "Linear" }] }] }} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Animation anwenden" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("Vorhandene Keyframes"));
  expect(execute).not.toHaveBeenCalled();
});

it("reports a failed command and lets the user retry", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<MotionPresets tree={tree} context={{ ...context, execute }} />);
  await user.click(screen.getByRole("button", { name: "Animation anwenden" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Animation konnte nicht hinzugefügt werden.");
  await user.click(screen.getByRole("button", { name: "Animation anwenden" }));
  expect(await screen.findByRole("status")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});


it("keeps both changes when direction and duration are changed in one input batch", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  render(<MotionPresets tree={tree} context={{ ...context, execute }} />);
  act(() => {
    fireEvent.click(screen.getByRole("button", { name: "Ausblenden" }));
    fireEvent.click(screen.getByRole("button", { name: "1 s" }));
  });
  await userEvent.click(screen.getByRole("button", { name: "Animation anwenden" }));
  expect(execute).toHaveBeenCalledWith("engine.batch", expect.objectContaining({ steps: expect.arrayContaining([
    { command: "prop.addKey", params: { comp: 1, layer: 2, timeBase: "comp", path: "transform/opacity", time: 0, value: 100 } },
    { command: "prop.addKey", params: { comp: 1, layer: 2, timeBase: "comp", path: "transform/opacity", time: 1, value: 0 } },
  ]) }));
});
