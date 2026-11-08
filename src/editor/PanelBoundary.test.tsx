import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { Input } from "@/components/ui/input";
import { PanelBoundary } from "./PanelBoundary";

function FailingPanel({ fail }: { fail: boolean }) {
  if (fail) throw new Error("Panel failure");
  return <p>Viewer ready</p>;
}

it("isolates a render failure and retries only that panel", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const user = userEvent.setup();
  try {
    const { rerender } = render(<><PanelBoundary name="Vorschau"><FailingPanel fail /></PanelBoundary><Input aria-label="Unaffected draft" defaultValue="Keep" /></>);
    const sibling = screen.getByRole("textbox", { name: "Unaffected draft" });
    expect(screen.getByRole("alert", { name: "Vorschau" })).toBeTruthy();
    rerender(<><PanelBoundary name="Vorschau"><FailingPanel fail={false} /></PanelBoundary><Input aria-label="Unaffected draft" defaultValue="Keep" /></>);
    await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(screen.getByText("Viewer ready")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Unaffected draft" })).toBe(sibling);
    expect(sibling).toHaveProperty("value", "Keep");
  } finally { consoleError.mockRestore(); }
});
