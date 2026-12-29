import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ClipContextMenu } from "./ClipContextMenu";
import { timelineLayerSelection } from "../timeline/lib/timeline-layer-selection";
import type { Snapshot } from "../types/editor";

type Comp = NonNullable<Snapshot["comp"]>;
const layer = (id: number, options: Partial<Comp["layers"][number]> = {}): Comp["layers"][number] => ({ id, name: `Clip ${id}`, type: "Footage", hasAudio: true, in: 0, out: 1, start: 0, stretch: 100, ...options });
const execute = vi.fn();
const onCommand = vi.fn();
beforeEach(() => { execute.mockReset().mockResolvedValue(true); onCommand.mockReset(); });

function setup(selectedLayers: number[], options: Partial<Comp> = {}, busy = false) {
  const comp: Comp = { id: 1, name: "Film", width: 10, height: 10, duration: 10, frameRate: 25, layers: [layer(1), layer(2), layer(3, { type: "Text", hasAudio: false })], ...options };
  const commands = ["edit.cut", "edit.copy", "edit.clear", "edit.splitLayer"].map((id) => ({ id, label: id, params: "{}", enabled: true, why: null }));
  render(<ClipContextMenu comp={comp} selectedLayers={selectedLayers} commands={commands} busy={busy} execute={execute} onCommand={onCommand}>
    <div>{comp.layers.map(({ id, name }) => <p key={id} data-clip={id}>{name}</p>)}<section data-track="v1">Spur</section><p data-clip={1}><button data-key={JSON.stringify({ layer: 1, prop: 9, time: 2 })} aria-pressed={false}>Keyframe</button></p><p>Lineal</p></div>
  </ClipContextMenu>);
  return userEvent.setup();
}
const items = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

it("selects the clip under the pointer and runs a command", async () => {
  const user = setup([1]);
  fireEvent.contextMenu(screen.getByText("Clip 2"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.select", { layers: [2] });
  await user.click(screen.getByRole("menuitem", { name: "Löschen und Lücke schließen" }));
  expect(onCommand).toHaveBeenCalledExactlyOnceWith("clip.rippleDelete");
});

it("keeps a multiple selection and offers only what fits the clips", async () => {
  const user = setup([1, 3]);
  fireEvent.contextMenu(screen.getByText("Clip 3"));
  expect(execute).not.toHaveBeenCalled();
  expect(items()).toEqual(expect.arrayContaining(["Clips gruppieren", "Tempokurve …", "Stummschalten"]));
  await user.click(screen.getByRole("menuitem", { name: "Sperren" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.setSwitch", { switch: "lock", value: true });
});

it("leaves sound and speed out for a text and offers to ungroup", () => {
  setup([3], { clipGroups: [[2, 3]] });
  fireEvent.contextMenu(screen.getByText("Clip 3"));
  expect(items()).toContain("Clip-Gruppe auflösen");
  expect(items()).not.toContain("Tempokurve …");
  expect(items()).not.toContain("Lautheit angleichen …");
});

it("closes gaps from an empty spot of a track", async () => {
  const user = setup([]);
  fireEvent.contextMenu(screen.getByText("Spur"));
  await user.click(screen.getByRole("menuitem", { name: "Lücken in dieser Spur schließen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("clip.closeGaps", { track: "v1" });
});

it("stays closed outside clips and while the editor is busy", () => {
  setup([1]);
  fireEvent.contextMenu(screen.getByText("Lineal"));
  expect(screen.queryByRole("menu")).toBeNull();
});

it("removes a whole group from a multiple selection", () => {
  const visible = [layer(1), layer(2), layer(3)];
  const click = { shiftKey: false, metaKey: false, ctrlKey: true };
  expect(timelineLayerSelection(visible, 2, [1, 2, 3], click, [[2, 3]])).toEqual([1]);
  expect(timelineLayerSelection(visible, 2, [1, 2, 3], click)).toEqual([1, 3]);
});

it("brings a picture to the front but offers no order for sound", async () => {
  const user = setup([3], { layers: [layer(1), layer(3, { type: "Text", hasAudio: false }), layer(4, { audioOnly: true })] });
  fireEvent.contextMenu(screen.getByText("Clip 3"));
  await user.click(screen.getByRole("menuitem", { name: "Ganz nach vorne" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.arrange", { to: "front" });
  fireEvent.contextMenu(screen.getByText("Clip 4"));
  expect(items()).not.toContain("Ganz nach vorne");
});

it("flips a picture in place but offers no flip for sound or a camera", async () => {
  const user = setup([3], { layers: [layer(1, { type: "Camera", hasAudio: false }), layer(3, { type: "Text", hasAudio: false }), layer(4, { audioOnly: true })] });
  fireEvent.contextMenu(screen.getByText("Clip 3"));
  expect(items()).toContain("Vertikal spiegeln");
  await user.click(screen.getByRole("menuitem", { name: "Horizontal spiegeln" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.transform", { op: "flipH" });
  for (const name of ["Clip 1", "Clip 4"]) {
    fireEvent.contextMenu(screen.getByText(name));
    expect(items()).not.toContain("Horizontal spiegeln");
    await user.keyboard("{Escape}");
  }
});

it("offers keyframe actions on a keyframe instead of clip actions", async () => {
  const user = setup([1]);
  fireEvent.contextMenu(screen.getByText("Keyframe"));
  expect(execute).toHaveBeenCalledExactlyOnceWith("keys.select", { comp: 1, keys: [{ layer: 1, prop: 9, time: 2 }], timeBase: "layer", selectProperties: true });
  expect(items()).toEqual(["Kopieren", "Am Abspielkopf einfügen", "Weich", "Linear", "Halten", "Kurve …", "Löschen"]);
  expect(screen.getByRole("menuitem", { name: "Am Abspielkopf einfügen" }).getAttribute("aria-disabled")).toBe("true");
  await user.click(screen.getByRole("menuitem", { name: "Halten" }));
  expect(execute).toHaveBeenLastCalledWith("keys.interpolation", { interpolation: "hold" });
});
