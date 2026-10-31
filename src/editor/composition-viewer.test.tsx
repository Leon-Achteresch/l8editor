import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CompositionViewer } from "./composition-viewer";

it("offers working next steps when no composition exists", () => {
  const create = vi.fn();
  const demo = vi.fn();
  render(<CompositionViewer comp={null} frame={null} busy={false} onCreate={create} onDemo={demo} />);
  fireEvent.click(screen.getByRole("button", { name: "Neue Komposition" }));
  fireEvent.click(screen.getByRole("button", { name: "Demo entdecken" }));
  expect(create).toHaveBeenCalledOnce();
  expect(demo).toHaveBeenCalledOnce();
});

it("does not confuse a missing frame with a missing composition", () => {
  const comp = { id: 1, name: "Study", width: 1280, height: 720, duration: 5, frameRate: 30, layers: [] };
  render(<CompositionViewer comp={comp} frame={null} busy onCreate={vi.fn()} onDemo={vi.fn()} />);
  expect(screen.getByText("Vorschau wird vorbereitet …")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Neue Komposition" })).toBeNull();
});
