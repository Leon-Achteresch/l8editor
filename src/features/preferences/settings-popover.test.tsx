import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { SettingsPopover } from "./settings-popover";

it("offers settings navigation once and closes with Escape, returning focus to the trigger", async () => {
  const user = userEvent.setup();
  render(<SettingsPopover />);
  const trigger = screen.getByRole("button", { name: "Einstellungen" });
  await user.click(trigger);
  expect(screen.queryByRole("group", { name: "Erscheinungsbild" })).toBeNull();
  expect(screen.getAllByRole("link")).toHaveLength(3);
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(trigger);
});

it("closes when navigating to app settings", async () => {
  const user = userEvent.setup();
  render(<SettingsPopover />);
  await user.click(screen.getByRole("button", { name: "Einstellungen" }));
  const link = screen.getByRole("link", { name: /App & Updates/ });
  expect(link.getAttribute("href")).toBe("#/settings/desktop");
  await user.click(link);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
