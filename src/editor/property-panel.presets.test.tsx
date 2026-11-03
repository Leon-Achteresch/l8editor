import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PropertyPanel } from "./property-panel";

it("keeps animation creation in the effects library instead of duplicating it in properties", () => {
  render(<PropertyPanel tree={{ uid: 0, path: "", name: "Layer", children: [] }} context={{ comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: vi.fn() }} />);
  expect(screen.queryByRole("button", { name: "Animationsvorlagen" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Animation anwenden" })).toBeNull();
});
