import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AddonLauncher } from "./AddonLauncher";

vi.mock("./lib/measure-match-cut-text", () => ({
  createMatchCutMeasure: () => (text: string) => text.length * 40,
}));

it("opens the single tool directly and preserves secondary options when collapsed", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<AddonLauncher busy={false} execute={execute} />);
  await user.click(screen.getByRole("button", { name: "Addons" }));
  expect(screen.queryByRole("navigation", { name: "Verfügbare Addons" })).toBeNull();
  expect(screen.getByRole("textbox", { name: "Wort oder Phrase" })).toBeTruthy();
  expect(screen.queryByRole("combobox", { name: "Match-Cut-Dauer" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Weitere Optionen" }));
  await user.click(screen.getByRole("combobox", { name: "Match-Cut-Dauer" }));
  await user.click(screen.getByRole("option", { name: "2 s" }));
  await user.click(screen.getByRole("button", { name: "Weitere Optionen" }));
  expect(screen.getByRole("button", { name: "Weitere Optionen" }).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("combobox", { name: "Match-Cut-Dauer" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Match Cut erstellen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch", expect.objectContaining({
    steps: expect.arrayContaining([{ command: "comp.new", params: expect.objectContaining({ duration: 2 }) }]),
  }));
  expect(await screen.findByRole("status")).toHaveProperty("textContent", "Komposition erstellt.");
});
