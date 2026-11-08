import { AuthSessionContext } from "./lib/auth-session-context";
import { useNativeSession } from "./hooks/use-native-session";
import type { AuthProviderProps } from "./types/auth-provider";
export function NativeSessionProvider({ children }: AuthProviderProps) {
  const session = useNativeSession();
  return <AuthSessionContext value={session}>{children}</AuthSessionContext>;
}
