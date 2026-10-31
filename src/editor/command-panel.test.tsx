import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CommandPanel } from "./command-panel";

const commands = [
  { id: "comp.new", label: "New Composition", params: "{name?}", enabled: true, why: null },
  { id: "edit.undo", label: "Undo", params: "{}", enabled: false, why: "Nothing to undo" },
];
it("executes selected engine commands with parsed parameters and rejects invalid JSON", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<CommandPanel commands={commands} busy={false} execute={execute} />);
  expect(screen.getByRole("combobox", { name: "Engine-Befehl" })).toHaveProperty("textContent", "Befehl auswählen");
  await user.type(screen.getByRole("textbox", { name: "Befehle suchen" }), "comp.new");
  expect(screen.getByRole("combobox", { name: "Engine-Befehl" })).toHaveProperty("textContent", "Befehl auswählen");
  await user.click(screen.getByRole("combobox", { name: "Engine-Befehl" }));
  await user.click(screen.getByRole("option", { name: "New Composition · comp.new" }));
  const input = screen.getByRole("textbox", { name: "Befehlsparameter" });
  await user.clear(input);
  await user.paste('{"name":"Test"}');
  await user.click(screen.getByRole("button", { name: "Befehl ausführen" }));
  expect(execute).toHaveBeenCalledWith("comp.new", { name: "Test" });
  await user.clear(input);
  await user.paste('[]');
  await user.click(screen.getByRole("button", { name: "Befehl ausführen" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(execute).toHaveBeenCalledTimes(1);
  await user.clear(screen.getByRole("textbox", { name: "Befehle suchen" }));
  await user.type(screen.getByRole("textbox", { name: "Befehle suchen" }), "Undo");
  expect(screen.getByRole("button", { name: "Befehl ausführen" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("combobox", { name: "Engine-Befehl" })).toHaveProperty("textContent", "Befehl auswählen");
  await user.click(screen.getByRole("combobox", { name: "Engine-Befehl" }));
  await user.click(screen.getByRole("option", { name: /Undo · edit.undo/ }));
  expect(screen.getByRole("button", { name: "Befehl ausführen" }).hasAttribute("disabled")).toBe(true);
});
