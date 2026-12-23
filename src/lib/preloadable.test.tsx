import { Suspense } from "react";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { preloadable } from "./preloadable";

const Part = ({ name }: { name: string }) => <p>{name}</p>;

it("shows a part right away once it was loaded ahead of time", async () => {
  const load = vi.fn(async () => Part);
  const Deferred = preloadable(load);
  await Deferred.preload();
  render(<Suspense fallback="Lädt"><Deferred name="Timeline" /></Suspense>);
  expect(screen.getByText("Timeline")).toBeTruthy();
  expect(load).toHaveBeenCalledOnce();
});

it("loads a part when it is needed before it was loaded", async () => {
  const Deferred = preloadable(async () => Part);
  render(<Suspense fallback="Lädt"><Deferred name="Timeline" /></Suspense>);
  expect(screen.getByText("Lädt")).toBeTruthy();
  expect(await screen.findByText("Timeline")).toBeTruthy();
});
