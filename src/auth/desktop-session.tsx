import { useAuth } from "@clerk/react";
import { useCallback } from "react";
import { DesktopSessionContext } from "@/features/desktop/lib/session-context";
import type { AuthProviderProps } from "./types/auth-provider";

export function DesktopSession({ children }: AuthProviderProps) {
  const { getToken, sessionClaims } = useAuth();
  const audience = sessionClaims?.aud;
  const integrated = audience === "convex" || (Array.isArray(audience) && audience.includes("convex"));
  const authorize = useCallback(() => getToken(integrated ? { skipCache: true } : { template: "convex", skipCache: true }), [getToken, integrated]);
  return <DesktopSessionContext value={authorize}>{children}</DesktopSessionContext>;
}
