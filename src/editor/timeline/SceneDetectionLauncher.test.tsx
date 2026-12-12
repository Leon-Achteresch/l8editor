import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { Snapshot } from "../types/editor";
import type { ExecuteCommand } from "../inspector/types/properties";
import { SceneDetectionLauncher } from "./SceneDetectionLauncher";

const { engineCall } = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../lib/engine", () => ({ engineCall }));
beforeEach(() => vi.clearAllMocks());

const comp: NonNullable<Snapshot["comp"]> = {
  id: 3, name: "Main", width: 1920, height: 1080, frameRate: 25, duration: 10,
  layers: [{ id: 7, name: "Interview", type: "Footage", in: 1, out: 9, start: 0, stretch: 100 }],
  timelineTracks: [{ id: "v1", name: "Video 1", kind: "video", layers: [7] }],
};
const layer = comp.layers[0];

it("previews fixed engine cuts and applies them as one marker command", async () => {
  const user = userEvent.setup();
  const execute = vi.fn<ExecuteCommand>().mockResolvedValue(true);
  engineCall.mockResolvedValue({ cuts: [2.4, 5.2], layers: [7] });
  render(<SceneDetectionLauncher comp={comp} layer={layer} busy={false} execute={execute} />);

  await user.click(screen.getByRole("button", { name: "Szenen erkennen" }));
  await user.click(screen.getByRole("button", { name: "Analysieren" }));
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("layer.sceneEditDetection", {
    comp: 3, layer: 7, mode: "detect", threshold: 0.25, wait: true,
  });
  expect(await screen.findByText("2 Schnittpunkte: 2.40 s · 5.20 s")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Marker setzen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.sceneEditDetection", {
    comp: 3, layer: 7, mode: "markers", cuts: [2.4, 5.2], wait: true,
  });
});

it("aborts without applying any change", async () => {
  const user = userEvent.setup();
  const execute = vi.fn<ExecuteCommand>().mockResolvedValue(true);
  render(<SceneDetectionLauncher comp={comp} layer={layer} busy={false} execute={execute} />);

  await user.click(screen.getByRole("button", { name: "Szenen erkennen" }));
  await user.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(engineCall).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
});

it("shows analysis failures and allows retry", async () => {
  const user = userEvent.setup();
  const execute = vi.fn<ExecuteCommand>().mockResolvedValue(true);
  engineCall.mockRejectedValueOnce(new Error("Video nicht lesbar"));
  render(<SceneDetectionLauncher comp={comp} layer={layer} busy={false} execute={execute} />);

  await user.click(screen.getByRole("button", { name: "Szenen erkennen" }));
  await user.click(screen.getByRole("button", { name: "Analysieren" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Video nicht lesbar");
  expect(screen.getByRole("button", { name: "Analysieren" }).hasAttribute("disabled")).toBe(false);
});
