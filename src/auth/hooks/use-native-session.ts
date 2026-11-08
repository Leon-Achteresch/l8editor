import { useCallback, useEffect, useRef, useState } from "react";
import { authCommand, authError, readAuthUser, readEmailChallenge } from "../lib/native-auth";
import type { AuthSession, AuthUser } from "../types/native-auth";

export function useNativeSession(): AuthSession {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const revision = useRef(0);

  const restore = useCallback(async () => {
    const current = ++revision.current;
    setError(null);
    try {
      const restored = readAuthUser(await authCommand<unknown>("native_auth_restore"));
      if (current === revision.current) setUser(restored);
    } catch (reason) { if (current === revision.current) setError(authError(reason)); }
    finally { if (current === revision.current) setLoaded(true); }
  }, []);
  useEffect(() => { void restore(); return () => { revision.current += 1; }; }, [restore]);

  const signIn = useCallback(async (code: string) => {
    const current = ++revision.current;
    const next = readAuthUser(await authCommand<unknown>("native_auth_sign_in", { code }));
    if (current === revision.current) { setUser(next); setError(null); }
  }, []);
  const signOut = useCallback(async () => {
    const current = ++revision.current;
    try { await authCommand("native_auth_sign_out"); }
    finally { if (current === revision.current) { setUser(null); setError(null); } }
  }, []);
  const reload = useCallback(async () => {
    if (!user) return restore();
    const current = revision.current;
    const next = readAuthUser(await authCommand<unknown>("native_auth_reload"));
    if (current === revision.current) { setUser(next); setError(null); }
  }, [user, restore]);
  const getToken = useCallback(async (forceRefresh = false) => {
    const current = revision.current;
    try {
      const token = await authCommand<string | null>("native_auth_token", { forceRefresh });
      if (current !== revision.current) return null;
      if (token === null) setUser(null);
      return token;
    } catch (reason) {
      if (current === revision.current) setError(authError(reason));
      return null;
    }
  }, []);
  const requestCode = useCallback(async (email: string) => readEmailChallenge(await authCommand<unknown>("native_auth_request_code", { email })), []);
  return { user, isLoaded, error, requestCode, signIn, signOut, reload, getToken };
}
