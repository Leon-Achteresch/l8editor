import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GlossaryHost } from "./GlossaryHost";

it("opens the glossary with F1 before the app has become idle", async () => {
  vi.spyOn(window, "requestIdleCallback").mockReturnValue(1);
  Element.prototype.scrollIntoView = vi.fn();
  render(<GlossaryHost />);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.keyDown(document.body, { key: "F1" });
  expect(await screen.findByRole("dialog", { name: "Begriffe erklären" })).toBeTruthy();
});
