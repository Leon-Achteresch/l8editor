import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { toast } from "@/lib/toast";
import { DeferredToaster } from "./DeferredToaster";

it("shows a message that arrived before the messages were loaded", async () => {
  vi.spyOn(window, "requestIdleCallback").mockReturnValue(1);
  toast.error("Sicherung fehlgeschlagen.");
  render(<DeferredToaster />);
  expect(await screen.findByText("Sicherung fehlgeschlagen.")).toBeTruthy();
  toast.success("Gespeichert.");
  expect(await screen.findByText("Gespeichert.")).toBeTruthy();
});

it("stays unloaded until the app is idle", () => {
  vi.spyOn(window, "requestIdleCallback").mockReturnValue(1);
  const { container } = render(<DeferredToaster />);
  expect(container.childElementCount).toBe(0);
});
