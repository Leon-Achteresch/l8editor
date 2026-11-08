import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { authCommand } from "../lib/native-auth";
import { useNativeSession } from "./use-native-session";
vi.mock("../lib/native-auth", async (original) => ({ ...await original<typeof import("../lib/native-auth")>(), authCommand: vi.fn() }));
const user = { id: "alice", subject: "appwrite:project:alice", email: "alice@example.com", emailVerified: true, name: "Alice", imageUrl: null };
beforeEach(() => vi.mocked(authCommand).mockReset().mockResolvedValue(user));
it("restores a native session without exposing persisted refresh credentials", async () => {
  const { result } = renderHook(useNativeSession);
  await waitFor(() => expect(result.current.isLoaded).toBe(true));
  expect(result.current.user).toEqual(user);
  expect(authCommand).toHaveBeenCalledWith("native_auth_restore");
  expect(result.current).not.toHaveProperty("refreshToken");
});
it("keeps the local session during a network outage and reports the failure", async () => {
  const { result } = renderHook(useNativeSession);
  await waitFor(() => expect(result.current.isLoaded).toBe(true));
  vi.mocked(authCommand).mockRejectedValueOnce("AUTH_NETWORK");
  await act(async () => { expect(await result.current.getToken(true)).toBeNull(); });
  expect(result.current.user?.id).toBe("alice");
  expect(result.current.error).toContain("Keine Verbindung");
});
it("clears a revoked native session and discards tokens arriving after sign-out", async () => {
  const { result } = renderHook(useNativeSession);
  await waitFor(() => expect(result.current.isLoaded).toBe(true));
  let finish: (token: unknown) => void = () => {};
  vi.mocked(authCommand).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; })).mockResolvedValueOnce(undefined);
  let token: Promise<string | null>;
  act(() => { token = result.current.getToken(); });
  await act(() => result.current.signOut());
  await act(async () => { finish("stale-token"); expect(await token).toBeNull(); });
  expect(result.current.user).toBeNull();
});
it("reports an unavailable OS keychain and allows restoring again", async () => {
  vi.mocked(authCommand).mockRejectedValueOnce("AUTH_STORAGE");
  const { result } = renderHook(useNativeSession);
  await waitFor(() => expect(result.current.isLoaded).toBe(true));
  expect(result.current.error).toContain("Schlüsselbund");
  await act(() => result.current.reload());
  expect(result.current.user?.id).toBe("alice");
  expect(result.current.error).toBeNull();
});
