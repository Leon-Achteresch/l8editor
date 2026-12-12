import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazyMotion, domAnimation } from "motion/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AudioKeyframesDialog } from "./AudioKeyframesDialog";
import type { Snapshot } from "../../types/editor";

const execute = vi.fn();
const onOpenChange = vi.fn();
const layer = (id: number, name: string, hasAudio: boolean) => ({ id, name, type: "Footage", hasAudio, in: 0, out: 2, start: 0, stretch: 100 });
const withAudio = { id: 1, name: "Main", width: 400, height: 200, duration: 2, frameRate: 25, layers: [layer(3, "Logo", false), layer(4, "Track", true)] } as unknown as Snapshot["comp"];
const silent = { id: 1, name: "Main", width: 400, height: 200, duration: 2, frameRate: 25, layers: [layer(3, "Logo", false)] } as unknown as Snapshot["comp"];

beforeEach(() => {
  execute.mockReset().mockResolvedValue(true);
  onOpenChange.mockReset();
});

function setup(comp: Snapshot["comp"], selectedLayers: number[]) {
  render(<LazyMotion features={domAnimation}>
    <AudioKeyframesDialog open onOpenChange={onOpenChange} comp={comp} selectedLayers={selectedLayers} execute={execute} />
  </LazyMotion>);
  return userEvent.setup();
}

it("binds the selected layer's scale with the given strength in one command", async () => {
  const user = setup(withAudio, [3]);
  const strength = screen.getByRole("spinbutton", { name: "Stärke" });
  await user.clear(strength);
  await user.type(strength, "0.5");
  await user.click(screen.getByRole("button", { name: "Erzeugen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("keys.audioToKeyframes", { comp: 1, bind: { layer: 3, path: "transform/scale", strength: 0.5 } });
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
});

it("creates only the amplitude null without a single selected layer", async () => {
  const user = setup(withAudio, []);
  expect(screen.queryByRole("spinbutton", { name: "Stärke" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Erzeugen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("keys.audioToKeyframes", { comp: 1 });
});

it("explains a missing audio track and runs nothing", () => {
  setup(silent, [3]);
  expect(screen.getByRole("alert").textContent).toContain("keine Ebene mit Ton");
  expect(screen.getByRole("button", { name: "Erzeugen" })).toHaveProperty("disabled", true);
  expect(execute).not.toHaveBeenCalled();
});

it("blocks an invalid strength and keeps the dialog open when the engine refuses", async () => {
  const user = setup(withAudio, [3]);
  const strength = screen.getByRole("spinbutton", { name: "Stärke" });
  await user.clear(strength);
  expect(screen.getByRole("button", { name: "Erzeugen" })).toHaveProperty("disabled", true);
  await user.type(strength, "2");
  execute.mockResolvedValueOnce(false);
  await user.click(screen.getByRole("button", { name: "Erzeugen" }));
  expect((await screen.findByRole("alert")).textContent).toContain("nicht erzeugt");
  expect(onOpenChange).not.toHaveBeenCalled();
});
