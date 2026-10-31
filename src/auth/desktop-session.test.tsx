import { renderHook } from "@testing-library/react";
import { useContext } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { DesktopSessionContext } from "@/features/desktop/lib/session-context";
import { DesktopSession } from "./desktop-session";

const auth = vi.hoisted(() => ({ getToken: vi.fn(), sessionClaims: { aud: "convex" } }));
vi.mock("@clerk/react", () => ({ useAuth: () => auth }));

beforeEach(() => { auth.sessionClaims.aud = "convex"; auth.getToken.mockResolvedValue("session-token"); });

it("uses fresh integrated Clerk tokens without requiring a legacy template", async () => {
  const { result } = renderHook(() => useContext(DesktopSessionContext), { wrapper: DesktopSession });
  expect(await result.current?.()).toBe("session-token");
  expect(auth.getToken).toHaveBeenCalledWith({ skipCache: true });
});

it("supports deployments still using the convex JWT template", async () => {
  auth.sessionClaims.aud = "other";
  const { result } = renderHook(() => useContext(DesktopSessionContext), { wrapper: DesktopSession });
  await result.current?.();
  expect(auth.getToken).toHaveBeenCalledWith({ template: "convex", skipCache: true });
});
