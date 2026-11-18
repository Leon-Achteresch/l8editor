import { renderHook } from "@testing-library/react";
import { useContext } from "react";
import { expect, it, vi } from "vitest";
import { DesktopSessionContext } from "@/features/desktop/lib/session-context";
import { DesktopSession } from "./desktop-session";
const auth = vi.hoisted(() => ({
  getToken: vi.fn().mockResolvedValue("session-token"),
  user: { subject: "member", emailVerified: true },
}));
vi.mock("./hooks/use-auth-session", () => ({ useAuthSession: () => auth }));
it("refreshes the authenticated native token for private updates", async () => {
  const { result } = renderHook(() => useContext(DesktopSessionContext), { wrapper: DesktopSession });
  expect(await result.current?.()).toBe("session-token");
  expect(auth.getToken).toHaveBeenCalledWith(true);
});

it("disconnects updates when the session is unverified", () => {
  auth.user.emailVerified = false;
  const { result } = renderHook(() => useContext(DesktopSessionContext), { wrapper: DesktopSession });
  expect(result.current).toBeNull();
  auth.user.emailVerified = true;
});
