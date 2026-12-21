import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AlignPopover } from "./AlignPopover";

function setup(selectedLayers: number[], busy = false) {
  const execute = vi.fn().mockResolvedValue(true);
  render(<AlignPopover selectedLayers={selectedLayers} busy={busy} execute={execute} />);
  return execute;
}

function open() { fireEvent.click(screen.getByRole("button", { name: "Ausrichten" })); }

function button(name: string) { return screen.getByRole("button", { name }) as HTMLButtonElement; }

it("aligns the selection to the chosen edge", () => {
  const execute = setup([1, 2]);
  open();
  fireEvent.click(button("Links ausrichten"));
  expect(execute).toHaveBeenCalledWith("layer.align", { edge: "left", to: "selection", layers: [1, 2] });
});

it("aligns to the composition after switching the reference", async () => {
  const user = userEvent.setup();
  const execute = setup([4]);
  open();
  expect(button("Unten ausrichten").disabled).toBe(true);
  await user.click(screen.getByRole("combobox", { name: "Ausrichten an" }));
  await user.click(screen.getByRole("option", { name: "Komposition" }));
  fireEvent.click(button("Unten ausrichten"));
  expect(execute).toHaveBeenCalledWith("layer.align", { edge: "bottom", to: "composition", layers: [4] });
});

it("distributes three or more layers and disables it below that", () => {
  setup([1, 2]);
  open();
  expect(button("Horizontal verteilen").disabled).toBe(true);
});

it("distributes along the chosen axis", () => {
  const execute = setup([1, 2, 3]);
  open();
  fireEvent.click(button("Vertikal verteilen"));
  expect(execute).toHaveBeenCalledWith("layer.distribute", { mode: "vcenter", layers: [1, 2, 3] });
});

it("disables the group without a selection", () => {
  setup([]);
  expect(button("Ausrichten").disabled).toBe(true);
});
