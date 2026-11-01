import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { HealthPage } from "./health-page";

vi.mock("@/convex/backend-indicator", () => ({ BackendIndicator: () => <span role="status">Verbindung wird geprüft</span> }));
vi.mock("@/features/desktop/hooks/use-desktop-info", () => ({ useDesktopInfo: vi.fn(() => ({ data: null, isPending: false, isError: false })) }));

it("shows the active settings section, backend status and runtime", () => {
  render(<HealthPage />);
  expect(screen.getByRole("link", { name: "Systemstatus" }).getAttribute("aria-current")).toBe("page");
  expect(screen.getByRole("status").textContent).toBe("Verbindung wird geprüft");
  expect(screen.getByText("Browser")).toBeTruthy();
  expect(screen.getByRole("link", { name: "App & Updates" }).getAttribute("href")).toBe("#/settings/desktop");
  expect(screen.getByRole("link", { name: "App & Updates" }).hasAttribute("aria-current")).toBe(false);
});
