import { useContext, useLayoutEffect } from "react";
import { NativeShellContext } from "../lib/native-shell-context";

export function useNativeShellSession(checkUpdates: () => Promise<void>, installing: boolean) {
  const register = useContext(NativeShellContext);
  if (!register) throw new Error("NativeShellProvider is required for the desktop session");
  useLayoutEffect(() => register({ checkUpdates, installing }), [register, checkUpdates, installing]);
}
