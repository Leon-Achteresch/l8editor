import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { CanvaImport } from "./CanvaImport";
vi.mock("convex/react", () => ({ useConvex: () => undefined }));
it("explains missing backend when opening Canva without a connection", async () => {
  render(<CanvaImport busy={false} execute={vi.fn()} />);
  await userEvent.click(screen.getByRole("button", { name: "Canva …" }));
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.getByText("Bitte zuerst die Backend-Verbindung einrichten und anmelden.")).toBeTruthy();
});
