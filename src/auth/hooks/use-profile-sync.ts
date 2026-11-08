import { hasOfflineAccess, rememberOfflineAccess } from "../lib/offline-access";
import { ConvexError } from "convex/values";
import { BETA_ACCESS_DENIED } from "../../../convex/lib/member_access";
import { useAuthSession } from "./use-auth-session";
import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../../convex/_generated/api";

export function useProfileSync() {
  const { user } = useAuthSession();
  const sync = useMutation(api.users.sync);
  const [ready, setReady] = useState(() => Boolean(user?.id && !navigator.onLine && hasOfflineAccess(user.id)));
  const [error, setError] = useState(false);
  const [denied, setDenied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const name = user?.name ?? null;
  const email = user?.email ?? null;
  const imageUrl = user?.imageUrl ?? null;
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setError(false);
    void sync({ name, email, imageUrl }).then(() => {
      if (active) { rememberOfflineAccess(userId, true); setReady(true); }
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(true);
      setDenied(reason instanceof ConvexError && reason.data === BETA_ACCESS_DENIED);
      if (reason instanceof ConvexError) rememberOfflineAccess(userId, false);
    });
    return () => { active = false; };
  }, [sync, userId, name, email, imageUrl, attempt]);

  return { ready, error, denied, retry: () => setAttempt((value) => value + 1) };
}
