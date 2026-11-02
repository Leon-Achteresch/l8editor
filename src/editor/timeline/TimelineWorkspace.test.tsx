import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { TimelineWorkspace } from "./TimelineWorkspace";
import type { TimelineWorkspaceProps } from "./types/workspace";

it("switches tools and applies a split snapshot in place without resetting the cut mode or timeline", async () => {
  const props: TimelineWorkspaceProps = {
    view: "layers", onViewChange: vi.fn(), busy: false, time: 1, selectedLayers: [], execute: vi.fn().mockResolvedValue(true),
    comp: { id: 1, name: "Main", width: 640, height: 360, duration: 5, frameRate: 30, layers: [
      { id: 7, name: "Clip", type: "Text", in: 0, out: 5, start: 0, stretch: 100 },
    ] },
  };
  const client = new QueryClient();
  const { rerender } = render(<QueryClientProvider client={client}><TimelineWorkspace {...props} /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Schneiden" }));
  const bar = screen.getByRole("button", { name: "Clip schneiden" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing timeline cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 0, 1000, 30));
  fireEvent.click(bar, { clientX: 600, detail: 1 });
  await waitFor(() => expect(props.execute).toHaveBeenCalledTimes(1));
  if (!props.comp) throw new Error("Missing comp");
  const original = props.comp.layers[0];
  if (!original) throw new Error("Missing clip");
  rerender(<QueryClientProvider client={client}><TimelineWorkspace {...props} comp={{ ...props.comp, layers: [
    { ...original, out: 2 }, { ...original, id: 8, name: "Clip 2", in: 2 },
  ] }} /></QueryClientProvider>);
  expect(screen.getByRole("button", { name: "Clip schneiden" })).toBe(bar);
  expect(screen.getByRole("button", { name: "Clip 2 schneiden" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Schneiden" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Auswahl" }));
  expect(screen.getByRole("button", { name: "Clip verschieben" })).toBe(bar);
});
