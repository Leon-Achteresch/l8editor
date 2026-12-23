import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { LazyMotion, domMax } from "motion/react";
import { expect, it, vi } from "vitest";
import { LazyAddonsPanel } from "./LazyAddonsPanel";
import { HIGHLIGHT } from "./test/addons";

vi.mock("../lib/engine", async (original) => ({ ...await original<typeof import("../lib/engine")>(), engineCall: () => Promise.resolve([HIGHLIGHT]) }));

it("loads with the first visit and stays for the next one", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const panel = (active: boolean) => <QueryClientProvider client={client}><LazyMotion features={domMax}><LazyAddonsPanel active={active} onOpen={vi.fn()} /></LazyMotion></QueryClientProvider>;
  const { container, rerender } = render(panel(false));
  expect(container.textContent).toBe("");
  rerender(panel(true));
  expect(await screen.findByRole("button", { name: "Text-Highlight" })).toBeTruthy();
  rerender(panel(false));
  expect(screen.getByRole("button", { name: "Text-Highlight" })).toBeTruthy();
});
