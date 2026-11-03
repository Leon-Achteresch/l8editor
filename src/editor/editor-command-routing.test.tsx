import { QueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppProviders } from "@/providers/app-providers";
import { AppShell } from "@/features/shell/app-shell";
import { Editor } from "./editor";
import type { EngineCommand, Snapshot } from "./types/editor";

const state = vi.hoisted(() => ({ execute: vi.fn().mockResolvedValue(true), commands: new Array<EngineCommand>() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn().mockResolvedValue([]) }));
vi.mock("./hooks/use-editor", () => ({ useEditor: () => ({ ...state, snapshot: {
  project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] },
  comp: { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] },
  layer: null, viewer: [],
} satisfies Snapshot, bindings: [], frame: null, busy: false, error: null, previewRevision: 0 }) }));

it("routes unbound native file commands through the file picker instead of a typed-path dialog", async () => {
  state.commands = [{ id: "file.saveCopyAsXml", label: "Save a Copy As XML", params: "{path}", enabled: true, why: null }];
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: vi.fn() });
  const user = userEvent.setup();
  render(<AppProviders queryClient={new QueryClient()}><AppShell><Editor /></AppShell></AppProviders>);
  await user.click(screen.getByRole("button", { name: "Befehle suchen …" }));
  await user.type(screen.getByPlaceholderText("Befehl suchen …"), "XML");
  await user.click(screen.getByRole("option", { name: "XML-Kopie speichern …" }));
  expect(state.execute).toHaveBeenCalledWith("file.saveCopyAsXml", {});
  expect(screen.queryByRole("textbox", { name: "Dateipfad" })).toBeNull();
});
