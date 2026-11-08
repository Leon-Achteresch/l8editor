import { useContext } from "react";
import { AuthSessionContext } from "../lib/auth-session-context";
export function useAuthSession() {
  const session = useContext(AuthSessionContext);
  if (!session) throw new Error("AuthSessionProvider is required");
  return session;
}
