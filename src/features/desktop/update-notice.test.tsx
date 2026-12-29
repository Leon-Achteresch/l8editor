import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { UpdateNotice } from "./update-notice";
import { DesktopUpdateContext } from "./lib/update-context";
import type { DesktopUpdates } from "./types/updates";

it("lets the user dismiss a notice without losing the pending update", async () => {
  const updates: DesktopUpdates = { phase: "available", version: "0.2.0", notes: null, releases: [], downloaded: 0, total: null, checkedAt: null, error: null, waitingForExport: false,
    check: vi.fn(), download: vi.fn(), install: vi.fn(), restart: vi.fn() };
  const { rerender } = render(<DesktopUpdateContext value={updates}><UpdateNotice /></DesktopUpdateContext>);
  expect(screen.getByRole("link", { name: "Zum Update" }).getAttribute("href")).toBe("#/settings/desktop");
  await userEvent.click(screen.getByRole("button", { name: "Update-Hinweis schließen" }));
  expect(screen.queryByRole("complementary", { name: "App-Update" })).toBeNull();
  expect(updates.install).not.toHaveBeenCalled();
  rerender(<DesktopUpdateContext value={{ ...updates, phase: "installed" }}><UpdateNotice /></DesktopUpdateContext>);
  expect(screen.getByRole("complementary", { name: "App-Update" })).toBeTruthy();
});
