import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { expect, it, vi } from "vitest";
import { PropertyField } from "../PropertyField";
import type { PropertyContext, PropertyValue } from "../types/properties";
import { computedNumbers } from "./lib/computed-numbers";

vi.mock("../../lib/engine", async (original) => ({ ...await original<object>(), engineCall: vi.fn().mockResolvedValue({}) }));

const property: PropertyValue = { uid: 8, path: "transform/position", name: "Position", type: "vec2", value: [100, 0], evaluated: [812.44, -3], keys: [], expression: "wiggle(2, 30)" };
const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 10, start: 0, stretch: 100, busy: false, execute: vi.fn() };

const show = (value: PropertyValue) => render(<QueryClientProvider client={new QueryClient()}><LazyMotion features={domAnimation}><PropertyField property={value} context={context} /></LazyMotion></QueryClientProvider>);

it("shows the computed value and keeps the stored one editable", () => {
  show(property);
  expect(screen.getByRole("status", { name: "Position berechnet" }).textContent).toBe("812,4 · -3");
  expect(screen.getByText("Grundwert")).toBeDefined();
  expect(screen.getByRole("spinbutton", { name: "Position X" })).toHaveProperty("value", "100");
});

it("shows only the stored value while the expression fails", () => {
  show({ ...property, evaluated: undefined });
  expect(screen.queryByRole("status", { name: "Position berechnet" })).toBeNull();
  expect(screen.queryByText("Grundwert")).toBeNull();
});

it("takes only as many numbers as the property has", () => {
  expect(computedNumbers({ ...property, evaluated: [1, 2, 3] })).toEqual([1, 2]);
  expect(computedNumbers({ ...property, type: "scalar", evaluated: 7 })).toEqual([7]);
  expect(computedNumbers({ ...property, type: "text", evaluated: "Hallo" })).toBeNull();
});
