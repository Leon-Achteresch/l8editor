import type { StudioFontConsentProps } from "./types/studio-chat-props";

export function StudioFontConsent({ args }: StudioFontConsentProps) {
  const { add, search }: { add?: unknown; search?: unknown } = typeof args === "object" && args !== null ? args : {};
  const wanted = typeof add === "string" ? `Die KI möchte „${add}“ ins Projekt holen.` : typeof search === "string" ? `Die KI sucht eine Schrift zu „${search}“.` : "Die KI möchte eine Schrift ins Projekt holen.";
  return <>
    <p>{wanted} Google sieht dabei deine Internet-Adresse, aus deinem Projekt geht nichts mit.</p>
    <p>Dein Ja gilt ab jetzt. Unter Einstellungen → Datenschutz nimmst du es zurück.</p>
  </>;
}
