import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { LicenseSettingsPage } from "./license-settings-page";

const runtime = vi.hoisted(() => ({ status: { state: "trial", daysLeft: 3 } as Record<string, unknown> }));
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

beforeEach(() => {
  runtime.status = { state: "trial", daysLeft: 3 };
  invoke.mockReset();
  invoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
    if (command === "license_status") return Promise.resolve(runtime.status);
    if (command === "license_activate") {
      if (args?.key !== "good-key") return Promise.reject(new Error("Lizenz ungültig."));
      return Promise.resolve({ state: "licensed", email: "kim@example.com", updatesUntil: "2027-12-01" });
    }
    if (command === "license_open_purchase") return Promise.resolve();
    return Promise.reject(new Error(`unexpected ${command}`));
  });
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><LicenseSettingsPage /></QueryClientProvider>);
}

it("activates a key and shows the licensed state", async () => {
  const user = userEvent.setup();
  renderPage();
  expect(await screen.findByText(/noch 3 Tage/)).toBeTruthy();
  await user.type(screen.getByLabelText("Lizenzschlüssel"), "good-key");
  await user.click(screen.getByRole("button", { name: "Aktivieren" }));
  expect(await screen.findByText(/Aktiv für kim@example.com/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Pro kaufen" })).toBeNull();
});

it("reports a rejected key", async () => {
  const user = userEvent.setup();
  renderPage();
  await user.type(await screen.findByLabelText("Lizenzschlüssel"), "bad-key");
  await user.click(screen.getByRole("button", { name: "Aktivieren" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Lizenz ungültig.");
});

it("offers the purchase after the trial and opens it", async () => {
  runtime.status = { state: "expired" };
  const user = userEvent.setup();
  renderPage();
  await user.click(await screen.findByRole("button", { name: "Pro kaufen" }));
  expect(invoke).toHaveBeenCalledWith("license_open_purchase");
});

it("hides key entry and purchase for self-built apps", async () => {
  runtime.status = { state: "selfBuilt" };
  renderPage();
  expect(await screen.findByText(/Eigenbau/)).toBeTruthy();
  expect(screen.queryByLabelText("Lizenzschlüssel")).toBeNull();
  expect(screen.queryByRole("button", { name: "Pro kaufen" })).toBeNull();
});

it("names the problem with a stored license", async () => {
  runtime.status = { state: "expired", licenseProblem: "Updates nur bis 1. Januar 2026." };
  renderPage();
  expect(await screen.findByText(/Gespeicherte Lizenz: Updates nur bis 1. Januar 2026./)).toBeTruthy();
});
