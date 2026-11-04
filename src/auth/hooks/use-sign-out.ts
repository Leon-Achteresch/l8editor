import { useRef, useState } from "react";
import type { SignOutCallback } from "../types/sign-out";

export function useSignOut(action: SignOutCallback) {
  const active = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (active.current) return;
    active.current = true;
    setPending(true);
    setError(null);
    try { await action(); }
    catch { setError("Abmelden fehlgeschlagen. Bitte erneut versuchen."); }
    finally { active.current = false; setPending(false); }
  };
  return { pending, error, submit };
}
