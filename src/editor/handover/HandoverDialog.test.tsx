import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { HandoverDialog } from "./HandoverDialog";

const native = vi.hoisted(() => ({ steps: [] as ((value: unknown) => void)[] }));
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true, invoke: vi.fn(),
  Channel: class { constructor(receive: (value: unknown) => void) { native.steps.push(receive); } },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));
vi.mock("../lib/editor-draft-commit", () => ({ commitEditorDrafts: vi.fn().mockResolvedValue(true) }));

const overview = { name: "Film", files: 12, bytes: 3_650_722_201, unused: 2, missing: ["weg.mp4"], fonts: [{ family: "Haus", reason: "license" }], personal: false };
let pack: { resolve: (value: number | null) => void; reject: (cause: unknown) => void };

beforeEach(() => {
  native.steps.length = 0;
  vi.mocked(save).mockReset().mockResolvedValue("/Austausch/Film.l8pack");
  vi.mocked(invoke).mockReset().mockImplementation(async (command) => {
    if (command === "handover_overview") return overview;
    if (command === "handover_pack") return new Promise((resolve, reject) => { pack = { resolve, reject }; });
    return null;
  });
});

function setup() {
  const onOpenChange = vi.fn();
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><MotionProvider><HandoverDialog open onOpenChange={onOpenChange} /></MotionProvider></QueryClientProvider>);
  return { user: userEvent.setup(), onOpenChange };
}

it("shows size, missing files and fonts before packing and sends the note", async () => {
  const { user, onOpenChange } = setup();
  expect(await screen.findByText("3,4 GB")).toBeTruthy();
  expect(screen.getByText(/12 Dateien · 2 unbenutzte Medien weggelassen/)).toBeTruthy();
  expect(screen.getByRole("list", { name: "Fehlende Dateien" }).textContent).toBe("weg.mp4");
  expect(screen.getByRole("list", { name: "Schriften nicht enthalten" }).textContent).toContain("Haus (Lizenz");
  await user.type(screen.getByRole("textbox", { name: "Stand" }), "Schnitt fertig");
  await user.type(screen.getByRole("textbox", { name: "Ansprechpartner" }), "Ben");
  await user.click(screen.getByRole("button", { name: "Speichern …" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("handover_pack", expect.objectContaining({
    path: "/Austausch/Film.l8pack", usedOnly: true, note: { from: "", status: "Schnitt fertig", open: "", contact: "Ben" },
  })));
  act(() => native.steps[0]({ done: 50, total: 200 }));
  expect(screen.getByText(/25 %/)).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(onOpenChange).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(invoke).toHaveBeenCalledWith("handover_cancel");
  await act(async () => pack.resolve(null));
  expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Stand" }).value).toBe("Schnitt fertig");
});

it("reports the finished package and errors", async () => {
  const { user, onOpenChange } = setup();
  await screen.findByText("3,4 GB");
  await user.click(screen.getByRole("button", { name: "Speichern …" }));
  await waitFor(() => expect(native.steps).toHaveLength(1));
  await act(async () => pack.reject("Auf dem Ziellaufwerk ist nicht genug Platz."));
  expect(screen.getByRole("alert").textContent).toBe("Auf dem Ziellaufwerk ist nicht genug Platz.");
  act(() => native.steps[0]({ done: 200, total: 200 }));
  expect(screen.queryByRole("progressbar")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Speichern …" }));
  await waitFor(() => expect(native.steps).toHaveLength(2));
  await act(async () => pack.resolve(1024 ** 3));
  expect(screen.getByRole("status").textContent).toBe("/Austausch/Film.l8pack1 GB");
  await user.click(screen.getByRole("button", { name: "Fertig" }));
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it("recounts for all media and stays idle when no file is chosen", async () => {
  vi.mocked(save).mockResolvedValue(null);
  const { user } = setup();
  await screen.findByText("3,4 GB");
  await user.click(screen.getByRole("checkbox", { name: "Nur benutzte Medien" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("handover_overview", { usedOnly: false }));
  await screen.findByText("3,4 GB");
  await user.click(screen.getByRole("button", { name: "Speichern …" }));
  expect(invoke).not.toHaveBeenCalledWith("handover_pack", expect.anything());
});
