import { SignIn, UserButton, useAuth } from "@clerk/react";
import { useConvexAuth } from "convex/react";
import type { AuthProviderProps } from "./types/auth-provider";
import "./auth.css";

export function AuthGate({ children }: AuthProviderProps) {
  const { isLoaded, isSignedIn, signOut } = useAuth();
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (!isLoaded) return <p role="status">Loading sign in…</p>;
  if (!isSignedIn) return <section className="auth-screen" aria-label="Sign in to l8editor"><SignIn routing="hash" /></section>;
  if (isLoading) return <p role="status">Connecting your account…</p>;
  if (!isAuthenticated) {
    return <section className="auth-screen" role="alert"><p>Your account could not connect to the backend. Please try signing in again.</p><button onClick={() => void signOut()}>Sign out</button></section>;
  }
  return <><div className="auth-account"><UserButton /></div>{children}</>;
}
