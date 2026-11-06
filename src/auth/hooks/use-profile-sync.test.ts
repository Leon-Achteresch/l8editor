import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useProfileSync } from "./use-profile-sync";

const mocks = vi.hoisted(() => ({
  sync: vi.fn(),
  user: { id: "alice", fullName: "Alice", primaryEmailAddress: { emailAddress: "alice@example.com" }, imageUrl: "https://img.clerk.com/alice.png" },
}));
vi.mock("@clerk/react", () => ({ useUser: () => ({ user: mocks.user }) }));
vi.mock("convex/react", () => ({ useMutation: () => mocks.sync }));
afterEach(() => { mocks.sync.mockReset(); });

it("creates the profile and synchronizes avatar changes while preserving the editor", async () => {
  mocks.sync.mockResolvedValue("user-id");
  const { result, rerender } = renderHook(() => useProfileSync());
  await waitFor(() => expect(result.current.ready).toBe(true));
  expect(mocks.sync).toHaveBeenCalledWith({ name: "Alice", email: "alice@example.com", imageUrl: "https://img.clerk.com/alice.png" });
  mocks.user.imageUrl = "https://img.clerk.com/new.png";
  rerender();
  await waitFor(() => expect(mocks.sync).toHaveBeenLastCalledWith({ name: "Alice", email: "alice@example.com", imageUrl: "https://img.clerk.com/new.png" }));
  expect(result.current.ready).toBe(true);
});

it("reports failed creation and supports retry", async () => {
  mocks.sync.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValue("user-id");
  const { result } = renderHook(() => useProfileSync());
  await waitFor(() => expect(result.current.error).toBe(true));
  expect(result.current.ready).toBe(false);
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.ready).toBe(true));
  expect(result.current.error).toBe(false);
});

it("keeps a previously verified profile available while starting offline", () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  localStorage.setItem("l8editor:verified-profile:alice", "1");
  mocks.sync.mockReturnValue(new Promise(() => {}));
  const { result } = renderHook(() => useProfileSync());
  expect(result.current.ready).toBe(true);
  vi.restoreAllMocks();
});
