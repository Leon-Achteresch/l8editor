import { useUser } from "@clerk/react";
import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../../convex/_generated/api";

export function useProfileSync() {
  const { user } = useUser();
  const sync = useMutation(api.users.sync);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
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
      if (active) setReady(true);
    }).catch(() => {
      if (active) setError(true);
    });
    return () => { active = false; };
  }, [sync, userId, name, email, imageUrl, attempt]);

  return { ready, error, retry: () => setAttempt((value) => value + 1) };
}
