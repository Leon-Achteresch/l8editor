import { hasOfflineAccess, rememberOfflineAccess } from "../lib/offline-access";
import { useUser } from "@clerk/react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { BETA_ACCESS_DENIED } from "../../../convex/lib/member_access";

export function useProfileSync() {
  const { user } = useUser();
  const sync = useMutation(api.users.sync);
  const [ready, setReady] = useState(() => Boolean(user?.id && !navigator.onLine && hasOfflineAccess(user.id)));
  const [error, setError] = useState(false);
  const [denied, setDenied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const name = user?.fullName ?? null;
  const email = user?.primaryEmailAddress?.emailAddress ?? null;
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
      const accessDenied = reason instanceof ConvexError && reason.data === BETA_ACCESS_DENIED;
      setDenied(accessDenied);
      if (reason instanceof ConvexError) rememberOfflineAccess(userId, false);
    });
    return () => { active = false; };
  }, [sync, userId, name, email, imageUrl, attempt]);

  return { ready, error, denied, retry: () => setAttempt((value) => value + 1) };
}
