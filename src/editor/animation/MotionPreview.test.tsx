import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { MotionPreview } from "./MotionPreview";

it("keeps the movement sample visible and stationary with reduced motion", () => {
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: query.includes("prefers-reduced-motion"), media: query,
    onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
  const { container } = render(<MotionProvider><MotionPreview preset="rise" options={{ duration: 0.6, direction: "out" }} playing /></MotionProvider>);
  const sample = container.querySelector<HTMLElement>(".motion-sample-subject");
  expect(sample?.style.opacity).toBe("1");
  expect(sample?.style.transform).not.toContain("translate");
});
