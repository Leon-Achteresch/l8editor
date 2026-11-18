import { isTauri } from "@tauri-apps/api/core";
import { ConvexProvider } from "convex/react";
import { AUTH_ENABLED, LOCAL_ONLY } from "./lib/auth-config";
import { convexClient } from "@/convex/lib/client";
import { AuthShell } from "./auth-shell";
import { DesktopSession } from "./desktop-session";
import { NativeSessionProvider } from "./native-session-provider";
import { NativeBackend } from "./native-backend";
import { nativeAuthConfigured } from "./lib/native-auth";
import type { AuthProviderProps } from "./types/auth-provider";
import { BackendErrorBoundary } from "@/convex/backend-error-boundary";
import { BackendHeartbeat } from "@/convex/backend-heartbeat";

export function AuthProvider({ children }: AuthProviderProps) {
  if (LOCAL_ONLY) {
    if (!isTauri() || !nativeAuthConfigured) return children;
    return <NativeSessionProvider><DesktopSession>{children}</DesktopSession></NativeSessionProvider>;
  }
  if (!convexClient) {
    return <AuthShell><section className="auth-state" role="alert"><h2>Convex-Verbindung einrichten</h2><p>Die App benötigt ein konfiguriertes Convex-Backend. VITE_CONVEX_URL prüfen und die App neu starten.</p></section></AuthShell>;
  }
  if (!AUTH_ENABLED) {
    return <ConvexProvider client={convexClient}><BackendErrorBoundary><BackendHeartbeat /></BackendErrorBoundary>{children}</ConvexProvider>;
  }

  if (!nativeAuthConfigured) {
    return <AuthShell><section className="auth-state" role="alert"><h2>Anmeldung einrichten</h2><p>Die Authentifizierung ist nicht vollständig konfiguriert.</p></section></AuthShell>;
  }
  return <NativeSessionProvider><NativeBackend>{children}</NativeBackend></NativeSessionProvider>;
}
