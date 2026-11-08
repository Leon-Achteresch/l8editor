import { ConvexProviderWithAuth } from "convex/react";
import { convexClient } from "@/convex/lib/client";
import { BackendErrorBoundary } from "@/convex/backend-error-boundary";
import { BackendHeartbeat } from "@/convex/backend-heartbeat";
import { useBackendAuth } from "./hooks/use-backend-auth";
import { AuthGate } from "./auth-gate";
import { DesktopSession } from "./desktop-session";
import type { AuthProviderProps } from "./types/auth-provider";
export function NativeBackend({ children }: AuthProviderProps) {
  if (!convexClient) return null;
  return <ConvexProviderWithAuth client={convexClient} useAuth={useBackendAuth}>
    <BackendErrorBoundary><BackendHeartbeat /></BackendErrorBoundary>
    <AuthGate><DesktopSession>{children}</DesktopSession></AuthGate>
  </ConvexProviderWithAuth>;
}
