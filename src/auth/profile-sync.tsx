import { Button } from "@/components/ui/button";
import "./profile-sync.css";
import { AuthShell } from "./auth-shell";
import { useProfileSync } from "./hooks/use-profile-sync";
import type { AuthProviderProps } from "./types/auth-provider";

export function ProfileSync({ children }: AuthProviderProps) {
  const { ready, error, retry } = useProfileSync();
  if (!ready) {
    return <AuthShell><section className="auth-state" aria-label="Profile setup" role={error ? "alert" : "status"}>
      <p>{error ? "Your profile could not be saved. Please try again." : "Preparing your profile…"}</p>
      {error && <Button variant="ghost" onClick={retry}>Try again</Button>}
    </section></AuthShell>;
  }
  return <>{error && <div className="auth-profile-error" role="alert">Profile changes could not be saved. <Button variant="ghost" onClick={retry}>Try again</Button></div>}{children}</>;
}
