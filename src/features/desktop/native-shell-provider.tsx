import { useCallback, useState } from "react";
import { useNativeShell } from "./hooks/use-native-shell";
import { useOpenedFiles } from "./hooks/use-opened-files";
import { NativeShellContext } from "./lib/native-shell-context";
import type { DesktopProviderProps } from "./types/desktop";
import type { NativeShellSession } from "./types/native-shell";

const noUpdateCheck = async () => {};

// Native close/quit must remain available on sign-in and configuration screens.
export function NativeShellProvider({ children }: DesktopProviderProps) {
  const [session, setSession] = useState<NativeShellSession | null>(null);
  const register = useCallback((next: NativeShellSession) => {
    setSession(next);
    return () => setSession((current) => current === next ? null : current);
  }, []);
  useNativeShell(session?.checkUpdates ?? noUpdateCheck, session?.installing ?? false, session !== null);
  useOpenedFiles(session !== null);
  return <NativeShellContext value={register}>{children}</NativeShellContext>;
}
