import { act, render, screen, waitFor } from "@testing-library/react";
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

afterEach(() => { vi.useRealTimers(); mocks.events.clear(); mocks.invoke.mockClear(); mocks.toastError.mockClear(); });

const EXPIRES_MS = 60_000;
const DANGEROUS = ["ai_confirm", { id: "dangerous", approve: true }];

async function clickJustAfterExpiry(second: "queued" | "sent on expiry") {
  render(<AiConfirmHost />);
  await waitFor(() => expect(mocks.events.has("ai:confirm")).toBe(true));
  const ask = (id: string, command: string) => act(() => mocks.events.get("ai:confirm")?.({ payload: { expires_in_ms: EXPIRES_MS, id, tool: "command_run", args: { id: command }, origin: "mcp" } }));
  ask("warm-up", "prefs.get");
  (await screen.findByRole("button", { name: "Ablehnen" })).click();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  await pass(1_000);
  ask("harmless", "prefs.get");
  await pass(1_000);
  if (second === "queued") ask("dangerous", "file.save");
  await pass(EXPIRES_MS - 1_000);
  if (second === "sent on expiry") ask("dangerous", "file.save");
  expect(screen.getByRole("alertdialog").textContent).toContain("Projekt speichern");
  act(() => screen.getByRole("button", { name: "Ausführen" }).click());
  expect(mocks.invoke).not.toHaveBeenCalledWith(...DANGEROUS);
  await pass(800);
  act(() => screen.getByRole("button", { name: "Ausführen" }).click());
  expect(mocks.invoke).toHaveBeenCalledWith(...DANGEROUS);
}

it("does not approve a waiting question with a click meant for an expired one", () => clickJustAfterExpiry("queued"));
it("does not approve a question sent the moment the last one expired", () => clickJustAfterExpiry("sent on expiry"));
