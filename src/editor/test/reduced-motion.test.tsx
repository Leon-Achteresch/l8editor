import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { PropertyPanel } from "../inspector/PropertyPanel";

it("shows panels immediately without a translated entrance when reduced motion is requested", () => {
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: query.includes("prefers-reduced-motion"), media: query,
    onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  render(<MotionProvider><PropertyPanel tree={null} context={null} /></MotionProvider>);
  const panel = screen.getByRole("region", { name: "Ebeneneigenschaften" });
  expect(panel.style.opacity).toBe("1");
  expect(panel.style.transform).not.toContain("translate");
});
