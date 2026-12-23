import { GlossaryTerm } from "@/components/glossary/GlossaryTerm";
import { Button } from "@/components/ui/button";
import { SettingsRow } from "@/features/preferences/settings-row";
import { SETTINGS } from "@/features/settings/lib/catalogue";
import { settingsLink } from "@/features/settings/lib/settings-link";
import type { ConnectionRowProps } from "./types/connection-row";

export function ConnectionRow({ connection: { title, when, to, sends, setting, term } }: ConnectionRowProps) {
  return <SettingsRow title={<GlossaryTerm id={term}>{title}</GlossaryTerm>} control={setting && <Button asChild variant="secondary" size="sm">
    <a href={settingsLink(SETTINGS[setting].section, setting)} aria-label={`${title}: Einstellung öffnen`}>Einstellung</a>
  </Button>}>
    <dl className="privacy-facts">
      <dt>Wann</dt><dd>{when}</dd>
      <dt>Wohin</dt><dd>{to}</dd>
      <dt>Was</dt><dd>{sends}</dd>
    </dl>
  </SettingsRow>;
}
