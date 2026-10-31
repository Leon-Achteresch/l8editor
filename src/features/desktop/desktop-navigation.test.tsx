import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { AppShell } from "@/features/shell/app-shell";

it("makes desktop updates reachable from the settings button", async () => {
  render(<AppShell>Editor</AppShell>);
  await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
  expect(screen.getByRole("link", { name: "App & Updates" }).getAttribute("href")).toBe("#/settings/desktop");
});

it("finds update settings in the existing workspace command palette", async () => {
  const user = userEvent.setup();
  render(<AppShell>Editor</AppShell>);
  await user.click(screen.getByRole("button", { name: "Arbeitsbereich durchsuchen …" }));
  await user.type(screen.getByRole("combobox"), "Updates");
  expect(screen.getByRole("option", { name: /App & Updates/ })).toBeTruthy();
});
