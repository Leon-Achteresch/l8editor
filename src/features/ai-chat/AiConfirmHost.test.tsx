import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { AiConfirmHost } from "./AiConfirmHost";

const mocks = vi.hoisted(() => ({ toastError: vi.fn(), invoke: vi.fn(async () => true), events: new Map<string, (event: { payload: unknown }) => void>() }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, handler: (event: { payload: unknown }) => void) => {
    mocks.events.set(name, handler);
    return () => mocks.events.delete(name);
  }),
}));
vi.mock("@/lib/toast", () => ({ toast: { error: mocks.toastError } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true }));

afterEach(() => { mocks.events.clear(); mocks.invoke.mockReset(); mocks.invoke.mockImplementation(async () => true); mocks.toastError.mockReset(); });

it("asks before a confirm tool runs and sends each answer to Rust", async () => {
  const user = userEvent.setup();
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));

  act(() => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "confirm-1", tool: "save_project", args: { path: "/a.ecproj" } } }));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("Projekt speichern");
  expect(dialog.textContent).toContain("Vorhandene Dateien können dabei ersetzt werden.");
  expect(screen.getByRole("list", { name: "Dateien und Ordner" }).textContent).toBe("/a.ecproj");
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-1", approve: true });

  act(() => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "confirm-2", tool: "command_batch", args: { steps: [{ id: "layer.newText" }, { id: "file.save" }] } } }));
  await screen.findByRole("alertdialog");
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["1 × Textebene", "1 × Projekt speichern"]);
  await user.click(screen.getByRole("button", { name: "Ablehnen" }));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-2", approve: false });
  expect(mocks.invoke).not.toHaveBeenCalledWith("ai_confirm", { id: "confirm-1", approve: false });
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
});

it("names an MCP client as the origin and reports an expired request", async () => {
  mocks.invoke.mockImplementation(async () => false);
  const user = userEvent.setup();
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));

  act(() => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "confirm-9", tool: "save_project", args: {}, origin: "mcp" } }));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("Ein anderes Programm (MCP) möchte");
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Die Rückfrage blieb eine Minute unbeantwortet. Es wurde nichts ausgeführt."));
});

it("does not take a double click for an answer to the next question", async () => {
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));
  const ask = (id: string, command: string) => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id, tool: "command_run", args: { id: command }, origin: "mcp" } });
  act(() => { ask("confirm-1", "prefs.get"); ask("confirm-2", "file.save"); });
  const button = await screen.findByRole("button", { name: "Ausführen" });
  act(() => button.click());
  for (let click = 0; click < 5; click += 1) act(() => screen.queryByRole("button", { name: "Ausführen" })?.click());
  expect(mocks.invoke.mock.calls).toEqual([["ai_confirm", { id: "confirm-1", approve: true }]]);
  expect(screen.getByRole("alertdialog").textContent).toContain("Projekt speichern");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ablehnen" }));

  await waitFor(() => expect(screen.getByRole("button", { name: "Ausführen" })).toHaveProperty("disabled", false), { timeout: 2000 });
  act(() => screen.getByRole("button", { name: "Ausführen" }).click());
  expect(mocks.invoke).toHaveBeenLastCalledWith("ai_confirm", { id: "confirm-2", approve: true });
});

it("also pauses for a question that arrives right after an answer, but declining always works", async () => {
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));
  const ask = (id: string) => act(() => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id, tool: "save_project", args: {}, origin: "mcp" } }));
  ask("confirm-1");
  const button = await screen.findByRole("button", { name: "Ausführen" });
  act(() => button.click());
  ask("confirm-2");
  act(() => screen.queryByRole("button", { name: "Ausführen" })?.click());
  expect(mocks.invoke).toHaveBeenCalledTimes(1);
  act(() => screen.getByRole("button", { name: "Ablehnen" }).click());
  expect(mocks.invoke).toHaveBeenLastCalledWith("ai_confirm", { id: "confirm-2", approve: false });
});

it("sums up a long batch and still shows every file", async () => {
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));
  const files = [...Array.from({ length: 23 }, (_, index) => `C:/clips/${index}.mp4`), "D:/other/stray.mp4"];
  const steps = [...files.map((path) => ({ id: "file.import", params: { paths: [path] } })), { id: "file.save" }];
  act(() => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "confirm-1", tool: "command_batch", args: { steps } } }));
  const dialog = await screen.findByRole("alertdialog", { name: "25 Schritte ausführen?" });
  expect(screen.getAllByRole("listitem").slice(0, 2).map((item) => item.textContent)).toEqual(["24 × Dateien importieren", "1 × Projekt speichern"]);
  for (const file of files) expect(dialog.textContent).toContain(file);
});

it("closes a question nobody answers and says that nothing happened", async () => {
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));
  act(() => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: 40, id: "confirm-1", tool: "save_project", args: {} } }));
  expect((await screen.findByRole("alertdialog")).textContent).toContain("innerhalb einer Minute");
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(mocks.toastError).toHaveBeenCalledWith("Die Rückfrage blieb eine Minute unbeantwortet. Es wurde nichts ausgeführt.");
  expect(mocks.invoke).not.toHaveBeenCalled();
});
