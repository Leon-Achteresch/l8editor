import { useCallback } from "react";
import { DesktopSessionContext } from "@/features/desktop/lib/session-context";
import { useAuthSession } from "./hooks/use-auth-session";
import type { AuthProviderProps } from "./types/auth-provider";
export function DesktopSession({ children }: AuthProviderProps) {
  const { getToken, user } = useAuthSession();
  const subject = user?.emailVerified ? user.subject : null;
  const authorize = useCallback(() => subject ? getToken(true) : Promise.resolve(null), [getToken, subject]);
  return <DesktopSessionContext value={subject ? authorize : null}>{children}</DesktopSessionContext>;
}
