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

export function AuthProvider({ children }: AuthProviderProps) {
  if (!AUTH_ENABLED) {
    return convexClient
      ? <ConvexProvider client={convexClient}>{children}</ConvexProvider>
      : <>{children}</>;
  }

  const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey || !convexClient) {
    return <AuthShell><section className="auth-state" role="alert"><h2>Your studio is almost ready.</h2><p>Sign in is currently unavailable. Please check the authentication configuration.</p></section></AuthShell>;
  }
  return (
    <ClerkProvider appearance={{ variables: clerkAppearance.variables }} localization={clerkLocalization} publishableKey={publishableKey} signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
      <ConvexProviderWithClerk client={convexClient} useAuth={useAuth}>
        <AuthGate>{children}</AuthGate>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
