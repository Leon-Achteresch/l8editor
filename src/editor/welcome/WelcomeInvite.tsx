import { Button } from "@/components/ui/button";
import type { WelcomeInviteProps } from "./types/welcome-invite";

export function WelcomeInvite({ busy, onStart, onDismiss }: WelcomeInviteProps) {
  return <section className="welcome-invite" aria-labelledby="welcome-invite-title">
    <div>
      <h2 id="welcome-invite-title">Zum ersten Mal hier?</h2>
      <p>In sechs kurzen Schritten bewegst du einen Titel und speicherst ihn als Video.</p>
    </div>
    <div className="welcome-invite-actions">
      <Button size="sm" disabled={busy} onClick={onStart}>Zeig es mir</Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onDismiss}>Später</Button>
    </div>
  </section>;
}
