import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { authError } from "../lib/native-auth";
import type { EmailChallenge } from "../types/native-auth";
import { useAuthSession } from "./use-auth-session";

export function useSignInForm() {
  const session = useAuthSession();
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState<EmailChallenge | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const code = String(new FormData(form).get("code") ?? "");
    locked.current = true; setPending(true); setError(null);
    try {
      if (challenge) await session.signIn(code);
      else setChallenge(await session.requestCode(email));
      form.reset();
    } catch (reason) { setError(authError(reason)); }
    finally { locked.current = false; setPending(false); }
  };
  const restart = () => { if (!locked.current) { setChallenge(null); setError(null); } };
  const retrySession = async () => {
    if (locked.current) return;
    locked.current = true; setPending(true); setError(null);
    try { await session.reload(); }
    catch (reason) { setError(authError(reason)); }
    finally { locked.current = false; setPending(false); }
  };
  return { retrySession, sessionError: session.error, email, setEmail, challenge, pending, error: error ?? session.error, submit, restart };
}
