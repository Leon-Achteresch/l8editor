import { Button } from "@/components/ui/button";
import { useSignOut } from "./hooks/use-sign-out";
import type { SignOutActionProps } from "./types/sign-out";

export function SignOutAction({ onSignOut }: SignOutActionProps) {
  const { pending, error, submit } = useSignOut(onSignOut);
  return <div>
    <Button variant="secondary" disabled={pending} aria-busy={pending} onClick={() => { void submit(); }}>Abmelden</Button>
    {error && <p role="status">{error}</p>}
  </div>;
}
