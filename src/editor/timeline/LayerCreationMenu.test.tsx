import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { LayerCreationMenu } from "./LayerCreationMenu";

it.each([
  ["Text", "layer.newText", { text: "Text" }],
  ["Farbfläche", "layer.newSolid", { color: "#7065ee" }],
  ["Form", "layer.newShape", {}], ["Null-Objekt", "layer.newNull", {}],
  ["Kamera", "layer.newCamera", {}], ["Licht", "layer.newLight", {}],
])("creates a %s layer from the timeline menu", async (label, command, params) => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<LayerCreationMenu busy={false} execute={execute} />);
  await user.click(screen.getByRole("button", { name: "Neue Ebene" }));
  await user.click(screen.getByRole("menuitem", { name: String(label) }));
  expect(execute).toHaveBeenCalledExactlyOnceWith(command, params);
});

it("disables creation while an engine operation is pending", () => {
  render(<LayerCreationMenu busy execute={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Neue Ebene" })).toHaveProperty("disabled", true);
});
