import { useCallback } from "react";
import { useAuthSession } from "./use-auth-session";
export function useBackendAuth() {
  const { user, isLoaded, getToken } = useAuthSession();
  const fetchAccessToken = useCallback(({ forceRefreshToken }: { forceRefreshToken: boolean }) => getToken(forceRefreshToken), [getToken]);
  return { isLoading: !isLoaded, isAuthenticated: Boolean(user?.emailVerified), fetchAccessToken };
}
