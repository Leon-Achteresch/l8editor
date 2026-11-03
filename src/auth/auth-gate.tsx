import { AccountConnectionControl } from "./account-connection-control";
import { SignOutAction } from "./sign-out-action";
import { SignIn, UserButton, useAuth } from "@clerk/react";
import type { AuthProviderProps } from "./types/auth-provider";
import { AccountControlContext } from "./lib/account-control-context";
import { ProfileSync } from "./profile-sync";
import { AuthShell } from "./auth-shell";
import { clerkAppearance } from "./lib/clerk-appearance";
import { useAuthGateStatus } from "./hooks/use-auth-gate-status";

export function AuthGate({ children }: AuthProviderProps) {
  const { signOut, userId } = useAuth();
  const status = useAuthGateStatus();
  if (status === "loading") return <AuthShell><p className="auth-state" role="status">Loading your studio…</p></AuthShell>;
  if (status === "signedOut") return <AuthShell><SignIn routing="hash" appearance={clerkAppearance} /></AuthShell>;
  if (status === "connecting") return <AuthShell><p className="auth-state" role="status" aria-label="Account connection">Connecting your account…</p></AuthShell>;
  if (status === "denied") {
    return <AuthShell><section className="auth-state" role="alert"><h2>Let’s reconnect.</h2><p>Your account could not connect to the backend. Please try signing in again.</p><SignOutAction onSignOut={signOut} /></section></AuthShell>;
  }
  return <ProfileSync key={userId}><AccountControlContext value={<AccountConnectionControl status={status}><UserButton userProfileMode="modal" /></AccountConnectionControl>}>{children}</AccountControlContext></ProfileSync>;
}
