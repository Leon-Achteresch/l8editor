import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TimelineLayerBar } from "../TimelineLayerBar";
import type { TimelineLayerBarProps } from "../types/row";

function options(): TimelineLayerBarProps {
  return { layer: { id: 7, name: "Clip", type: "Text", in: 1, out: 4, start: 0, stretch: 100 },
    duration: 5, frameRate: 30, busy: false, selected: false, cutMode: false, onCut: vi.fn(), execute: vi.fn().mockResolvedValue(true) };
}

it("shows the cut line immediately on C mode activation without moving the pointer or remounting", () => {
  const props = options();
  const { container, rerender } = render(<TimelineLayerBar {...props} />);
  const bar = screen.getByRole("button", { name: "Clip verschieben" });
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing timeline cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 0, 1000, 30));
  fireEvent.pointerEnter(bar, { clientX: 600 });
  expect(container.querySelector(".timeline-cut-preview")).toBeNull();
  rerender(<TimelineLayerBar {...props} cutMode />);
  expect(screen.getByRole("button", { name: "Clip schneiden" })).toBe(bar);
  expect(container.querySelector(".timeline-cut-preview")?.getAttribute("style")).toContain("40%");
  expect(container.querySelector(".timeline-cut-time")?.textContent).toBe("00:00:02:00");
  fireEvent.pointerLeave(bar);
  expect(container.querySelector(".timeline-cut-preview")).toBeNull();
});

it("keeps the pending cut visible and the cursor responsive while the engine applies the cut", () => {
  const props = options();
  const { container } = render(<TimelineLayerBar {...props} cutMode busy pendingCut={{ layer: 7, time: 2.5 }} />);
  const bar = screen.getByRole("button", { name: "Clip schneiden" });
  expect(bar.hasAttribute("disabled")).toBe(false);
  expect(bar.getAttribute("aria-disabled")).toBe("true");
  expect(container.querySelector('[data-pending="true"]')).not.toBeNull();
  const cell = bar.closest(".layer-time-cell");
  if (!cell) throw new Error("Missing timeline cell");
  vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 0, 1000, 30));
  fireEvent.pointerMove(bar, { clientX: 800 });
  expect(container.querySelector(".timeline-cut-preview")?.getAttribute("style")).toContain("60%");
  fireEvent.click(bar, { clientX: 600, detail: 1 });
  expect(props.onCut).not.toHaveBeenCalled();
});
