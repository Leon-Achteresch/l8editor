import { useTelemetryIdentity } from "@/features/telemetry/hooks/use-telemetry-identity";
import { Button } from "@/components/ui/button";
import { SignIn, UserButton, useAuth } from "@clerk/react";
import { useConvexAuth } from "convex/react";
import type { AuthProviderProps } from "./types/auth-provider";
import { AccountControlContext } from "./lib/account-control-context";
import { ProfileSync } from "./profile-sync";
import { AuthShell } from "./auth-shell";
import { clerkAppearance } from "./lib/clerk-appearance";

export function AuthGate({ children }: AuthProviderProps) {
  const { isLoaded, isSignedIn, signOut, userId } = useAuth();
  const { isLoading, isAuthenticated } = useConvexAuth();
  useTelemetryIdentity(isSignedIn ? userId : null);
  if (!isLoaded) return <AuthShell><p className="auth-state" role="status">Loading your studio…</p></AuthShell>;
  if (!isSignedIn) return <AuthShell><SignIn routing="hash" appearance={clerkAppearance} /></AuthShell>;
  if (isLoading) return <AuthShell><p className="auth-state" role="status" aria-label="Account connection">Connecting your account…</p></AuthShell>;
  if (!isAuthenticated) {
    return <AuthShell><section className="auth-state" role="alert"><h2>Let’s reconnect.</h2><p>Your account could not connect to the backend. Please try signing in again.</p><Button variant="secondary" onClick={() => void signOut()}>Sign out</Button></section></AuthShell>;
  }
  return <ProfileSync key={userId}><AccountControlContext value={<UserButton userProfileMode="modal" />}>{children}</AccountControlContext></ProfileSync>;
}
