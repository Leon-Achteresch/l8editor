import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EditorLayout } from "./EditorLayout";
import type { EditorLayoutSlotProps } from "./types/editor-layout";
import { STACKED_LAYOUT_QUERY } from "./hooks/use-stacked-layout";

const mounts = vi.fn();

function Slot({ name }: EditorLayoutSlotProps) {
  useEffect(() => mounts(name), [name]);
  return <section aria-label={name} />;
}

function renderLayout() {
  return render(
    <EditorLayout
      library={<Slot name="library" />}
      viewer={<Slot name="viewer" />}
      inspector={<Slot name="inspector" />}
      timeline={<Slot name="timeline" />}
    />,
  );
}

function mockViewport(initiallyStacked: boolean) {
  let stacked = initiallyStacked;
  const listeners = new Set<() => void>();
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    get matches() { return query === STACKED_LAYOUT_QUERY && stacked; },
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    dispatchEvent: vi.fn(),
  }) as unknown as MediaQueryList);
  return (next: boolean) => act(() => {
    stacked = next;
    listeners.forEach((listener) => listener());
  });
}

function mockGroupSize(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(height);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width, height }));
}

describe("EditorLayout", () => {
  beforeEach(() => mounts.mockClear());
  afterEach(() => localStorage.clear());

  it("isolates a failing panel and keeps the other panels mounted", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = true;
    function Inspector() {
      if (fail) throw new Error("Inspector failure");
      return <section aria-label="inspector" />;
    }
    render(<EditorLayout library={<Slot name="library" />} viewer={<Slot name="viewer" />} inspector={<Inspector />} timeline={<Slot name="timeline" />} />);
    expect(screen.getByRole("alert", { name: "Inspector" })).toBeTruthy();
    expect(screen.getAllByRole("region").map((region) => region.getAttribute("aria-label"))).toEqual(["library", "viewer", "timeline"]);
    mounts.mockClear();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(screen.getByRole("region", { name: "inspector" })).toBeTruthy();
    expect(mounts).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("renders the slots in stacking order", () => {
    renderLayout();
    const order = screen.getAllByRole("region").map((region) => region.getAttribute("aria-label"));
    expect(order).toEqual(["library", "viewer", "timeline", "inspector"]);
  });

  it("offers named, focusable separators", async () => {
    mockViewport(false);
    renderLayout();
    const names = screen.getAllByRole("separator").map((separator) => separator.getAttribute("aria-label"));
    expect(names).toEqual(["Breite Bibliothek", "Höhe Timeline", "Breite Inspector"]);
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("separator", { name: "Breite Bibliothek" }));
  });

  it("resizes a panel from the keyboard and persists the layout", async () => {
    mockViewport(false);
    mockGroupSize(1200, 800);
    renderLayout();
    const separator = screen.getByRole("separator", { name: "Breite Inspector" });
    const before = separator.getAttribute("aria-valuenow");
    separator.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(separator.getAttribute("aria-valuenow")).not.toBe(before);
    expect(localStorage.getItem("react-resizable-panels:l8-editor-layout-columns")).not.toBeNull();
  });

  it("restores saved pane proportions after the workspace is mounted again", async () => {
    mockViewport(false);
    mockGroupSize(1200, 800);
    const view = renderLayout();
    const separator = screen.getByRole("separator", { name: "Breite Inspector" });
    separator.focus();
    await userEvent.keyboard("{ArrowLeft}");
    const resized = Number(separator.getAttribute("aria-valuenow"));
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem("react-resizable-panels:l8-editor-layout-columns") ?? "{}");
      expect(saved["editor-layout-main"]).toBeCloseTo(resized, 2);
    });
    view.unmount(); renderLayout();
    expect(Number(screen.getByRole("separator", { name: "Breite Inspector" }).getAttribute("aria-valuenow"))).toBeCloseTo(resized, 2);
  });

  it("keeps slot components mounted when switching to the stacked layout", () => {
    const setStacked = mockViewport(false);
    renderLayout();
    const viewer = screen.getByRole("region", { name: "viewer" });
    setStacked(true);
    expect(screen.getByRole("region", { name: "viewer" })).toBe(viewer);
    expect(screen.getByRole("separator", { name: "Höhe Timeline" }).getAttribute("aria-disabled")).toBe("true");
    setStacked(false);
    expect(mounts).toHaveBeenCalledTimes(4);
  });

  it("ignores corrupt stored layouts", () => {
    localStorage.setItem("react-resizable-panels:l8-editor-layout-columns", "{broken");
    localStorage.setItem("react-resizable-panels:l8-editor-layout-rows", JSON.stringify({ "editor-layout-stage": "big" }));
    renderLayout();
    expect(screen.getByRole("region", { name: "timeline" })).toBeTruthy();
  });
});
