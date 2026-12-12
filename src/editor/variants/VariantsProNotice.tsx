import { Button } from "@/components/ui/button";

export function VariantsProNotice() {
  return (
    <div className="variants-pro" role="status">
      <p>Varianten aus CSV gehören zu l8editor Pro. Die Testphase ist abgelaufen.</p>
      <Button asChild variant="outline"><a href="#/settings/license">Lizenz öffnen</a></Button>
    </div>
  );
}
