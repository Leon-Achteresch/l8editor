import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Input } from "@/components/ui/input";
import { PanelBoundary } from "./panel-boundary";

function FailingPanel({ fail }: { fail: boolean }) {
  if (fail) throw new Error("Panel failure");
  return <p>Viewer ready</p>;
}

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

it("isolates a render failure and retries only that panel", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<><PanelBoundary name="Vorschau"><FailingPanel fail /></PanelBoundary><Input aria-label="Unaffected draft" defaultValue="Keep" /></>);
  const sibling = screen.getByRole("textbox", { name: "Unaffected draft" });
  expect(screen.getByRole("alert", { name: "Vorschau" }).textContent).toContain("Vorschau konnte nicht angezeigt werden.");
  rerender(<><PanelBoundary name="Vorschau"><FailingPanel fail={false} /></PanelBoundary><Input aria-label="Unaffected draft" defaultValue="Keep" /></>);
  await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
  expect(screen.getByText("Viewer ready")).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Unaffected draft" })).toBe(sibling);
  expect(sibling).toHaveProperty("value", "Keep");
});

it("hides the failure notice while its panel is closed", () => {
  const { rerender } = render(<PanelBoundary name="KI-Chat" hidden={false}><FailingPanel fail /></PanelBoundary>);
  expect(screen.getByRole("alert", { name: "KI-Chat" })).toBeTruthy();
  rerender(<PanelBoundary name="KI-Chat" hidden><FailingPanel fail /></PanelBoundary>);
  expect(screen.queryByRole("alert")).toBeNull();
});
