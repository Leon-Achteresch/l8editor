import { ConvexProvider } from "convex/react";
import { AUTH_ENABLED } from "./lib/auth-config";
import { ClerkProvider, useAuth } from "@clerk/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { convexClient } from "@/convex/lib/client";
import { AuthShell } from "./auth-shell";
import { clerkAppearance } from "./lib/clerk-appearance";
import { clerkLocalization } from "./lib/clerk-localization";
import { AuthGate } from "./auth-gate";
import type { AuthProviderProps } from "./types/auth-provider";
import { DesktopSession } from "./desktop-session";
import { BackendErrorBoundary } from "@/convex/backend-error-boundary";
import { BackendHeartbeat } from "@/convex/backend-heartbeat";

export function AuthProvider({ children }: AuthProviderProps) {
  if (!convexClient) {
    return <AuthShell><section className="auth-state" role="alert"><h2>Convex-Verbindung einrichten</h2><p>Die App benötigt ein konfiguriertes Convex-Backend. VITE_CONVEX_URL prüfen und die App neu starten.</p></section></AuthShell>;
  }
  if (!AUTH_ENABLED) {
    return <ConvexProvider client={convexClient}><BackendErrorBoundary><BackendHeartbeat /></BackendErrorBoundary>{children}</ConvexProvider>;
  }

  const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey || !convexClient) {
    return <AuthShell><section className="auth-state" role="alert"><h2>Dein Studio ist fast bereit.</h2><p>Die Anmeldung ist derzeit nicht verfügbar. Bitte die Authentifizierungskonfiguration prüfen.</p></section></AuthShell>;
  }
  return (
    <ClerkProvider appearance={{ variables: clerkAppearance.variables }} localization={clerkLocalization} publishableKey={publishableKey} signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
      <ConvexProviderWithClerk client={convexClient} useAuth={useAuth}>
        <BackendErrorBoundary><BackendHeartbeat /></BackendErrorBoundary>
        <AuthGate><DesktopSession>{children}</DesktopSession></AuthGate>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
