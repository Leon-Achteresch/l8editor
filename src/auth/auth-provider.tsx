import { ClerkProvider, useAuth } from "@clerk/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { convexClient } from "@/convex/lib/client";
import { AuthGate } from "./auth-gate";
import type { AuthProviderProps } from "./types/auth-provider";

export function AuthProvider({ children }: AuthProviderProps) {
  const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey || !convexClient) {
    return <section role="alert">Authentication is not configured. Set VITE_CLERK_PUBLISHABLE_KEY and VITE_CONVEX_URL.</section>;
  }
  return (
    <ClerkProvider publishableKey={publishableKey} signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/">
      <ConvexProviderWithClerk client={convexClient} useAuth={useAuth}>
        <AuthGate>{children}</AuthGate>
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
