import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { AppShell } from "@/features/shell/app-shell";

it("opens the settings page from the header", async () => {
  render(<AppShell>Editor</AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
  expect(window.location.hash).toBe("#/settings/general");
});

it("finds update settings in the existing workspace command palette", async () => {
  const user = userEvent.setup();
  render(<AppShell>Editor</AppShell>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByRole("combobox"), "Neue Versionen");
  await user.click(screen.getByRole("option", { name: /Neue Versionen/ }));
  expect(window.location.hash).toBe("#/settings/desktop?setting=updates.mode");
});
