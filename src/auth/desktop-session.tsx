import { useCallback } from "react";
import { DesktopSessionContext } from "@/features/desktop/lib/session-context";
import { useAuthSession } from "./hooks/use-auth-session";
import type { AuthProviderProps } from "./types/auth-provider";
export function DesktopSession({ children }: AuthProviderProps) {
  const { getToken } = useAuthSession();
  const authorize = useCallback(() => getToken(true), [getToken]);
  return <DesktopSessionContext value={authorize}>{children}</DesktopSessionContext>;
}
