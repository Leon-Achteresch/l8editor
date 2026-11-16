import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CanvaImport } from "./CanvaImport";
vi.mock("@/convex/lib/client", () => ({ convexConfig: { status: "missing" } }));
it("explains missing backend when opening Canva without a connection", async () => {
  render(<CanvaImport busy={false} execute={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: "Canva …" }));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.getByText("Canva-Verbindung ist noch nicht konfiguriert.")).toBeTruthy();
});
