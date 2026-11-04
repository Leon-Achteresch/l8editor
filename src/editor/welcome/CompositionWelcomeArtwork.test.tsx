import { render, screen } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { expect, it, vi } from "vitest";
import { CompositionWelcomeArtwork } from "./CompositionWelcomeArtwork";

vi.mock("@/hooks/use-motion-feedback", () => ({ useMotionFeedback: () => ({ reducedMotion: true }) }));

it("presents a still illustration without playback controls for reduced motion", () => {
  render(<LazyMotion features={domAnimation}><CompositionWelcomeArtwork busy={false} /></LazyMotion>);
  expect(screen.getByRole("figure", { name: /Out of frame:/ })).toBeTruthy();
  expect(screen.getByRole("figure").textContent).toBe("");
  expect(screen.queryByRole("button")).toBeNull();
});
