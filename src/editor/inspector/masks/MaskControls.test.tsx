import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { PropertyContext } from "../types/properties";
import { maskEditingKey, useMaskEditingStore } from "@/stores/mask-editing-store";
import { MaskControls } from "./MaskControls";

const execute = vi.fn();
const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 10, start: 0, stretch: 100, busy: false, execute, layers: [{ id: 2, name: "Video" }, { id: 3, name: "Titel" }] };

beforeEach(() => { execute.mockReset().mockResolvedValue(true); });

it("adds a mask to the shown layer", async () => {
  render(<MaskControls hasMasks={false} context={context} />);
  await userEvent.click(screen.getByRole("button", { name: "Maske hinzufügen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.addMask", { layer: 2 });
});

it("uses another layer as matte and never offers the layer itself", async () => {
  render(<MaskControls hasMasks={false} context={context} />);
  expect(screen.queryByRole("combobox", { name: "Sichtbar nach" })).toBeNull();
  await userEvent.click(screen.getByRole("combobox", { name: "Maskieren mit" }));
  expect(screen.queryByRole("option", { name: "Video" })).toBeNull();
  await userEvent.click(screen.getByRole("option", { name: "Titel" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.setTrackMatte", { layers: [2], matte: 3, kind: "alpha" });
});

it("changes the kind and removes the matte again", async () => {
  render(<MaskControls hasMasks={false} context={{ ...context, layers: [{ id: 2, name: "Video", trackMatte: { layer: 3, kind: "Luma Inverted Matte" } }, { id: 3, name: "Titel" }] }} />);
  expect(screen.getByRole("combobox", { name: "Sichtbar nach" }).textContent).toBe("Helligkeit umgekehrt");
  await userEvent.click(screen.getByRole("combobox", { name: "Maskieren mit" }));
  await userEvent.click(screen.getByRole("option", { name: "Keine Ebene" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.setTrackMatte", { layers: [2], matte: null, kind: "lumainverted" });
});

it("opens the shape on the canvas after adding a mask and closes it again", async () => {
  const user = userEvent.setup();
  render(<MaskControls hasMasks context={context} />);
  await user.click(screen.getByRole("button", { name: "Maske hinzufügen" }));
  expect(useMaskEditingStore.getState().layer).toBe(maskEditingKey(context.comp, context.layer));
  await user.click(screen.getByRole("button", { name: "Fertig" }));
  expect(useMaskEditingStore.getState().layer).toBeNull();
  expect(screen.getByRole("button", { name: "Im Bild formen" }).getAttribute("aria-pressed")).toBe("false");
});
