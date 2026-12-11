import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useConfirmRequests } from "./use-confirm-requests";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), handlers: new Map<string, (event: { payload: unknown }) => void>() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, handler: (event: { payload: unknown }) => void) => {
    mocks.handlers.set(name, handler);
    return () => mocks.handlers.delete(name);
  }),
}));

it("declines every confirmation request until the dialog exists", async () => {
  const { unmount } = renderHook(() => useConfirmRequests());
  await waitFor(() => expect(mocks.handlers.has("ai:confirm")).toBe(true));
  mocks.handlers.get("ai:confirm")?.({ payload: { id: "confirm-3", tool: "save_project", args: {} } });
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-3", approve: false });
  unmount();
  expect(mocks.handlers.has("ai:confirm")).toBe(false);
});
