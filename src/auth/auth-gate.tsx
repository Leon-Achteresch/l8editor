import { useWorkspaceSync } from "@/convex/sync/hooks/use-workspace-sync";
import { AccountConnectionControl } from "./account-connection-control";
import { SignOutAction } from "./sign-out-action";
import { useAuthSession } from "./hooks/use-auth-session";
import { NativeSignIn } from "./native-sign-in";
import { NativeAccountMenu } from "./native-account-menu";
import type { AuthProviderProps } from "./types/auth-provider";
import { AccountControlContext } from "./lib/account-control-context";
import { ProfileSync } from "./profile-sync";
import { AuthShell } from "./auth-shell";
import { useAuthGateStatus } from "./hooks/use-auth-gate-status";

export function AuthGate({ children }: AuthProviderProps) {
  const { signOut, user, error } = useAuthSession();
  const userId = user?.id;
  const subject = user?.subject;
  const status = useAuthGateStatus();
  useWorkspaceSync(status === "ready" || status === "reconnecting" || status === "disconnected" ? subject : null);
  if (status === "loading") return <AuthShell><p className="auth-state" role="status">Studio wird geladen …</p></AuthShell>;
  if (status === "signedOut") return <AuthShell><NativeSignIn /></AuthShell>;
  if (status === "connecting") return <AuthShell><p className="auth-state" role="status" aria-label="Kontoverbindung">Konto wird verbunden …</p></AuthShell>;
  if (status === "denied") {
    return <AuthShell><section className="auth-state" role="alert"><h2>Erneut verbinden</h2><p>{error ?? "Dein Konto konnte keine Verbindung zum Backend herstellen. Bitte melde dich erneut an."}</p><SignOutAction onSignOut={signOut} /></section></AuthShell>;
  }
  return <ProfileSync key={userId}><AccountControlContext value={<AccountConnectionControl status={status}><NativeAccountMenu /></AccountConnectionControl>}>{children}</AccountControlContext></ProfileSync>;
}
