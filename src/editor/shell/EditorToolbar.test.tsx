import { act, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useCollabStore } from "@/features/collab/lib/collab-store";
import { IDLE_STATUS } from "@/features/collab/lib/idle-status";
import { EditorToolbar } from "./EditorToolbar";

const action = vi.fn();
const toolbar = <EditorToolbar name="Film" busy={false} active dirty={false} canUndo={false} canRedo={false} onProjects={action} onUndo={action} onRedo={action} onExport={action} execute={action} />;

beforeEach(() => useCollabStore.setState({ status: IDLE_STATUS }));

it("never tells a guest that the shared project is saved", () => {
  render(toolbar);
  expect(screen.getByRole("button", { name: "Gespeichert" })).toBeTruthy();
  act(() => useCollabStore.setState({ status: { ...IDLE_STATUS, role: "guest", phase: "active" } }));
  expect(screen.queryByText("Gespeichert")).toBeNull();
  expect(screen.getByText("Speichert der Gastgeber")).toBeTruthy();
  act(() => useCollabStore.setState({ status: { ...IDLE_STATUS, role: "guest", phase: "ended" } }));
  expect(screen.getByRole("button", { name: "Gespeichert" })).toBeTruthy();
});
