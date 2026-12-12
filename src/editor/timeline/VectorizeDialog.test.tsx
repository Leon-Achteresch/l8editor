import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { Snapshot } from "../types/editor";
import type { ExecuteCommand } from "../inspector/types/properties";
import { VectorizeDialog } from "./VectorizeDialog";

const { engineCall } = vi.hoisted(() => ({ engineCall: vi.fn() }));
vi.mock("../lib/engine", () => ({ engineCall }));
beforeEach(() => vi.clearAllMocks());

const comp: NonNullable<Snapshot["comp"]> = {
  id: 3, name: "Main", width: 80, height: 60, frameRate: 25, duration: 10,
  layers: [{ id: 7, name: "Logo", type: "Footage", in: 0, out: 10, start: 0, stretch: 100 }],
  timelineTracks: [{ id: "v1", name: "Video 1", kind: "video", layers: [7] }],
};

it("previews luminance and creates one editable shape with the chosen parameters", async () => {
  const user = userEvent.setup();
  const execute = vi.fn<ExecuteCommand>().mockResolvedValue(true);
  const onOpenChange = vi.fn();
  engineCall.mockResolvedValue({ paths: [{ vertices: [[1, 1], [10, 1], [10, 10]], in_tangents: [[0, 0], [0, 0], [0, 0]], out_tangents: [[0, 0], [0, 0], [0, 0]], closed: true }], width: 80, height: 60, count: 1 });
  render(<VectorizeDialog comp={comp} layer={comp.layers[0]} busy={false} execute={execute} open onOpenChange={onOpenChange} />);

  await screen.findByRole("img", { name: "Konturvorschau" });
  expect(engineCall).toHaveBeenCalledWith("layer.autoTrace", {
    comp: 3, layer: 7, channel: "luminance", threshold: 50, tolerance: 1, invert: false, preview: true,
  });
  fireEvent.change(screen.getByRole("slider", { name: "Schwellwert" }), { target: { value: "62" } });
  fireEvent.change(screen.getByRole("slider", { name: "Toleranz" }), { target: { value: "2.5" } });
  await waitFor(() => expect(engineCall).toHaveBeenLastCalledWith("layer.autoTrace", {
    comp: 3, layer: 7, channel: "luminance", threshold: 62, tolerance: 2.5, invert: false, preview: true,
  }));
  await user.click(screen.getByRole("switch", { name: "Umkehren" }));
  await waitFor(() => expect(engineCall).toHaveBeenLastCalledWith("layer.autoTrace", {
    comp: 3, layer: 7, channel: "luminance", threshold: 62, tolerance: 2.5, invert: true, preview: true,
  }));
  await user.click(screen.getByRole("button", { name: "Formebene erstellen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.autoTrace", {
    comp: 3, layer: 7, channel: "luminance", threshold: 62, tolerance: 2.5, invert: true, output: "shape",
  });
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it("cancels without applying and reports preview failures", async () => {
  const user = userEvent.setup();
  const execute = vi.fn<ExecuteCommand>().mockResolvedValue(true);
  const onOpenChange = vi.fn();
  engineCall.mockRejectedValue(new Error("Video nicht lesbar"));
  render(<VectorizeDialog comp={comp} layer={comp.layers[0]} busy={false} execute={execute} open onOpenChange={onOpenChange} />);

  expect((await screen.findByRole("alert")).textContent).toContain("Video nicht lesbar");
  await user.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(execute).not.toHaveBeenCalled();
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
