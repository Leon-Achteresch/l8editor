import { hasOfflineAccess } from "../lib/offline-access";
import { useAuthSession } from "./use-auth-session";
import { useConvexAuth } from "convex/react";
import { useState } from "react";
import type { AuthGateSession } from "../types/auth-gate-session";
import type { AuthGateStatus } from "../types/auth-gate-status";

const NO_SESSION: AuthGateSession = { userId: null, verified: false, awaitingReset: false };

function nextSession(session: AuthGateSession, userId: string | null, isAuthenticated: boolean): AuthGateSession {
  let next = session;
  if (next.userId !== userId) next = { userId, verified: false, awaitingReset: next.userId !== null && isAuthenticated };
  if (next.awaitingReset && !isAuthenticated) next = { ...next, awaitingReset: false };
  if (userId && isAuthenticated && !next.verified && !next.awaitingReset) next = { ...next, verified: true };
  return next;
}

export function useAuthGateStatus(): AuthGateStatus {
  const { isLoaded, user } = useAuthSession();
  const isSignedIn = Boolean(user?.emailVerified);
  const userId = user?.id;
  const { isLoading, isAuthenticated, isRefreshing } = useConvexAuth();
  const [session, setSession] = useState(NO_SESSION);
  const signedInUserId = isLoaded && isSignedIn ? userId ?? null : null;
  const offlineSession = session.userId === null && signedInUserId && !navigator.onLine && hasOfflineAccess(signedInUserId)
    ? { userId: signedInUserId, verified: true, awaitingReset: false }
    : session;
  const next = nextSession(offlineSession, signedInUserId, isAuthenticated);
  if (next !== session) setSession(next);

  if (!isLoaded) return "loading";
  if (!isSignedIn) return "signedOut";
  if (next.verified) {
    if (isAuthenticated && !isRefreshing) return "ready";
    return isAuthenticated || isLoading ? "reconnecting" : "disconnected";
  }
  return isLoading || next.awaitingReset ? "connecting" : "denied";
}
