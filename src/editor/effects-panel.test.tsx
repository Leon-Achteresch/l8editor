import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { EffectsPanel } from "./effects-panel";
import type { PropertyContext } from "./types/properties";

const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: async () => true };

it("filters the effect registry and applies an effect to the explicit selected layer", async () => {
  const user = userEvent.setup();
  const client = new QueryClient();
  client.setQueryData(["engine", "effects"], [
    { id: "ec.blur.gaussian", name: "Gaussian Blur", category: "Blur" },
    { id: "ec.color.tint", name: "Tint", category: "Color" },
  ]);
  const execute = vi.fn().mockResolvedValue(true);
  render(<QueryClientProvider client={client}><EffectsPanel context={{ ...context, execute }} /></QueryClientProvider>);
  await user.type(screen.getByRole("textbox", { name: "Effekte suchen" }), "blur");
  expect(screen.queryByRole("option", { name: "Tint · Color" })).toBeNull();
  expect(screen.getByRole("combobox", { name: "Effekt auswählen" })).toHaveProperty("textContent", "Effekt auswählen");
  expect(screen.getByRole("button", { name: "Effekt anwenden" }).hasAttribute("disabled")).toBe(true);
  await user.click(screen.getByRole("combobox", { name: "Effekt auswählen" }));
  expect(screen.queryByRole("option", { name: "Tint · Color" })).toBeNull();
  await user.click(screen.getByRole("option", { name: "Gaussian Blur · Blur" }));
  await user.click(screen.getByRole("button", { name: "Effekt anwenden" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("effect.apply", { comp: 1, layers: [2], effect: "ec.blur.gaussian" });
  await user.clear(screen.getByRole("textbox", { name: "Effekte suchen" }));
  await user.type(screen.getByRole("textbox", { name: "Effekte suchen" }), "not-found");
  expect(screen.getByText("Keine passenden Effekte.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Effekt anwenden" }).hasAttribute("disabled")).toBe(true);
  client.clear();
});
