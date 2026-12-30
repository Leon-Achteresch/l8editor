import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useConfirmRequests } from "./use-confirm-requests";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(async () => true), handlers: new Map<string, (event: { payload: unknown }) => void>() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke, isTauri: () => true }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, handler: (event: { payload: unknown }) => void) => {
    mocks.handlers.set(name, handler);
    return () => mocks.handlers.delete(name);
  }),
}));

it("queues confirmation requests and answers them in order", async () => {
  const { result, unmount } = renderHook(() => useConfirmRequests());
  await waitFor(() => expect(mocks.handlers.has("ai:confirm")).toBe(true));
  act(() => {
    mocks.handlers.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "confirm-1", tool: "save_project", args: {} } });
    mocks.handlers.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "confirm-2", tool: "run_script", args: { code: "1" } } });
    mocks.handlers.get("ai:confirm")?.({ payload: { tool: "invalid" } });
  });
  expect(result.current.request?.id).toBe("confirm-1");
  act(() => result.current.answer(true));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-1", approve: true });
  expect(result.current.request?.tool).toBe("run_script");
  act(() => result.current.answer(false));
  expect(mocks.invoke).toHaveBeenCalledWith("ai_confirm", { id: "confirm-2", approve: false });
  expect(result.current.request).toBeNull();
  unmount();
  expect(mocks.handlers.has("ai:confirm")).toBe(false);
});

it("leaves requests of a running studio answer to the studio, but not those of other programs", async () => {
  useAiActivityStore.setState({ owner: "studio" });
  const { result, unmount } = renderHook(() => useConfirmRequests());
  await waitFor(() => expect(mocks.handlers.has("ai:confirm")).toBe(true));
  act(() => mocks.handlers.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "studio-1", tool: "save_project", args: {} } }));
  expect(result.current.request).toBeNull();
  act(() => mocks.handlers.get("ai:confirm")?.({ payload: { expires_in_ms: 60_000, id: "mcp-1", tool: "save_project", args: {}, origin: "mcp" } }));
  expect(result.current.request?.id).toBe("mcp-1");
  unmount();
  useAiActivityStore.setState({ owner: null });
});
