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

it("shows a guest the name of the shared project without hidden characters", () => {
  useCollabStore.setState({ status: { ...IDLE_STATUS, role: "guest", phase: "active", project: "Größe 🎬\u202Egnp" } });
  render(toolbar);
  expect(screen.getByText("Größe 🎬[U+202E]gnp").tagName).toBe("BDI");
  expect(screen.queryByText("Film")).toBeNull();
  act(() => useCollabStore.setState({ status: { ...IDLE_STATUS, role: "host", phase: "active" } }));
  expect(screen.getByText("Film")).toBeTruthy();
});
