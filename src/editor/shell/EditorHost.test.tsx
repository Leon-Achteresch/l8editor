import { useEffect } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Input } from "@/components/ui/input";
import { EditorVisibilityContext } from "../lib/editor-visibility-context";
import { EditorHost } from "./EditorHost";

const { mounted, unmounted } = vi.hoisted(() => ({ mounted: vi.fn(), unmounted: vi.fn() }));
vi.mock("../Editor", () => ({ Editor: function EditorFixture() {
  useEffect(() => { mounted(); return () => { unmounted(); }; }, []);
  return <Input aria-label="Editor draft" defaultValue="" />;
} }));

it("initializes only on first visit and retains editor controls across route visibility changes", () => {
  const { rerender, unmount } = render(<EditorVisibilityContext value={false}><EditorHost /></EditorVisibilityContext>);
  expect(mounted).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).toBeNull();
  rerender(<EditorVisibilityContext value><EditorHost /></EditorVisibilityContext>);
  const draft = screen.getByRole("textbox", { name: "Editor draft" });
  fireEvent.change(draft, { target: { value: "Unsaved search" } });
  expect(mounted).toHaveBeenCalledOnce();
  rerender(<EditorVisibilityContext value={false}><EditorHost /></EditorVisibilityContext>);
  expect(draft.isConnected).toBe(true);
  expect(draft.closest(".editor-host")?.hasAttribute("inert")).toBe(true);
  expect(unmounted).not.toHaveBeenCalled();
  rerender(<EditorVisibilityContext value><EditorHost /></EditorVisibilityContext>);
  expect(screen.getByRole("textbox", { name: "Editor draft" })).toBe(draft);
  expect(draft).toHaveProperty("value", "Unsaved search");
  expect(mounted).toHaveBeenCalledOnce();
  unmount();
  expect(unmounted).toHaveBeenCalledOnce();
});
