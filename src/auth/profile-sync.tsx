import { Button } from "@/components/ui/button";
import "./profile-sync.css";
import { AuthShell } from "./auth-shell";
import { useProfileSync } from "./hooks/use-profile-sync";
import type { AuthProviderProps } from "./types/auth-provider";

export function ProfileSync({ children }: AuthProviderProps) {
  const { ready, error, retry } = useProfileSync();
  if (!ready) {
    return <AuthShell><section className="auth-state" aria-label="Profil einrichten" role={error ? "alert" : "status"}>
      <p>{error ? "Dein Profil konnte nicht gespeichert werden. Bitte erneut versuchen." : "Profil wird vorbereitet …"}</p>
      {error && <Button variant="ghost" onClick={retry}>Erneut versuchen</Button>}
    </section></AuthShell>;
  }
  return <>{error && <div className="auth-profile-error" role="alert">Profiländerungen konnten nicht gespeichert werden. <Button variant="ghost" onClick={retry}>Erneut versuchen</Button></div>}{children}</>;
}
