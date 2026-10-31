import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { WindowControls } from "./window-controls";
import { usesCustomWindowControls, usesMacWindowHeader } from "./lib/window-platform";

const actions = vi.hoisted(() => ({ minimize: vi.fn(), toggleMaximize: vi.fn(), close: vi.fn() }));
const runtime = vi.hoisted(() => ({ desktop: true }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => actions }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => runtime.desktop }));
beforeEach(() => { vi.resetAllMocks(); runtime.desktop = true; });

it.each(["Win32", "Linux x86_64", "MacIntel"])("shows custom controls only on desktop Windows and Linux: %s", (platform) => {
  vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
  expect(usesCustomWindowControls()).toBe(platform !== "MacIntel");
  expect(usesMacWindowHeader()).toBe(platform === "MacIntel");
  runtime.desktop = false;
  expect(usesCustomWindowControls()).toBe(false);
  expect(usesMacWindowHeader()).toBe(false);
  vi.restoreAllMocks();
});

it("minimizes, toggles maximize and requests a normal close", async () => {
  const user = userEvent.setup();
  render(<WindowControls />);
  await user.click(screen.getByRole("button", { name: "Minimieren" }));
  await user.click(screen.getByRole("button", { name: "Maximieren oder wiederherstellen" }));
  await user.click(screen.getByRole("button", { name: "Schließen" }));
  expect(actions.minimize).toHaveBeenCalledOnce();
  expect(actions.toggleMaximize).toHaveBeenCalledOnce();
  expect(actions.close).toHaveBeenCalledOnce();
});

it("reports failed window actions", async () => {
  actions.minimize.mockRejectedValue(new Error("denied"));
  render(<WindowControls />);
  await userEvent.click(screen.getByRole("button", { name: "Minimieren" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Fensteraktion fehlgeschlagen");
});
