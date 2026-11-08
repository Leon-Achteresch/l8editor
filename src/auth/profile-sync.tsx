import { useAuthSession } from "./hooks/use-auth-session";
import { Button } from "@/components/ui/button";
import "./profile-sync.css";
import { AuthShell } from "./auth-shell";
import { useProfileSync } from "./hooks/use-profile-sync";
import { SignOutAction } from "./sign-out-action";
import type { AuthProviderProps } from "./types/auth-provider";

export function ProfileSync({ children }: AuthProviderProps) {
  const { ready, error, denied, retry } = useProfileSync();
  const { signOut } = useAuthSession();
  if (denied) {
    return <AuthShell><section className="auth-state" role="alert" aria-label="Kein Beta-Zugang">
      <h2>Kein Zugang zur Beta</h2>
      <p>Die Beta ist nur für Konten mit einer freigegebenen Firmen-E-Mail-Adresse verfügbar. Melde dich mit deiner Firmenadresse an.</p>
      <SignOutAction onSignOut={signOut} />
    </section></AuthShell>;
  }
  if (!ready) {
    return <AuthShell><section className="auth-state" aria-label="Profil einrichten" role={error ? "alert" : "status"}>
      <p>{error ? "Dein Profil konnte nicht gespeichert werden. Bitte erneut versuchen." : "Profil wird vorbereitet …"}</p>
      {error && <Button variant="ghost" onClick={retry}>Erneut versuchen</Button>}
    </section></AuthShell>;
  }
  return <>{error && <div className="auth-profile-error" role="alert">Profiländerungen konnten nicht gespeichert werden. <Button variant="ghost" onClick={retry}>Erneut versuchen</Button></div>}{children}</>;
}
