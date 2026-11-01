# Rechtstexte: Prüfstand und offene Angaben

Stand: 1. November 2026. Keine Rechtsberatung; abschließende anwaltliche Prüfung
vor Veröffentlichung empfohlen.

Die beiden Entwürfe sind ausdrücklich keine freigegebenen Veröffentlichungsfassungen.
Sie wurden noch nicht als Vertragsbedingungen in den Registrierungsablauf eingebunden.

## Bestätigter technischer Stand

- Clerk-Anmeldung und Convex-Profilsynchronisierung; siehe `docs/authentication.md`.
- Convex speichert Nutzerkennungen, Name, E-Mail, Profilbild-URL und Änderungszeit.
- Löschen eines Clerk-Kontos entfernt dessen Convex-Datensatz derzeit nicht
  automatisch. Ein vollständiger Löschprozess muss vor einer entsprechenden
  Zusage eingerichtet werden.
- Lokale Projektverarbeitung, keine dadurch eingerichtete Cloud-Projektsicherung.
- PostHog EU mit Ereignissen, Nutzerkennung, Fehlern und maskiertem Replay;
  siehe `docs/telemetry.md` und `src/features/telemetry/lib/telemetry.ts`.
- PostHog initialisiert derzeit ohne vorherige Einwilligung. Die Einwilligung
  und ihre Widerrufbarkeit, die der Datenschutzentwurf beschreibt, sind ein
  noch umzusetzendes Zielmodell. Maskierung ersetzt keine Rechtsgrundlage.
- Sentry wurde nicht in die Anwendung integriert und wird deshalb nicht als
  tatsächlicher Empfänger aufgeführt.

## Vor Freigabe klären

1. Betreiber, Anschrift, Kontakt, Rechtsform und gegebenenfalls Datenschutzbeauftragter.
2. Kostenlos/Kauf/Abo, B2C/B2B, Beta/Regelbetrieb und genauer Vertragsschluss.
3. Tatsächliche Aufbewahrungsfristen für Profile, Protokolle, Analytics und Replays.
4. Verträge nach Art. 28 DSGVO, Anbieteridentitäten, Regionen und Transfergrundlagen.
5. Hosting, Update-Downloads, Anmeldedienste und gegebenenfalls Zahlungsanbieter.
6. Einwilligung vor SDK-Start, getrennte Auswahl für Analyse/Replay, Widerruf,
   Nachweis und Löschung auch bei Convex und PostHog.
7. Leicht zugängliche Rechtstexte vor Registrierung und wirksame Einbeziehung
   der AGB. Kenntnisnahme der Datenschutzerklärung nicht als pauschale
   datenschutzrechtliche Einwilligung behandeln.
8. Bei Verbraucherverträgen: Informationspflichten, gegebenenfalls Widerruf und
   Kündigung, außerdem das Datenmodell nach § 327 Abs. 3 BGB prüfen.

## Quellen

- [§ 25 TDDDG – Endgerätezugriffe](https://www.gesetze-im-internet.de/ttdsg/__25.html)
- [DSGVO, insbesondere Art. 6, 7, 13, 28 und 44 ff.](https://eur-lex.europa.eu/eli/reg/2016/679/oj)
- [§ 327 BGB – digitale Produkte und personenbezogene Daten](https://www.gesetze-im-internet.de/bgb/__327.html)
- [DSK-Orientierungshilfe zu digitalen Diensten](https://www.bfdi.bund.de/SharedDocs/Downloads/DE/DSK/Orientierungshilfen/OH_Digitale-Dienste.pdf?__blob=publicationFile&v=1)
- [PostHog: Privacy compliance](https://posthog.com/docs/privacy)
- [PostHog: Replay und Maskierung](https://posthog.com/learn/session-replay/pocket-guide/protecting-user-privacy)
- [Clerk: Datenschutz und Rollen](https://clerk.com/legal/privacy)
- [Clerk: Unterauftragsverarbeiter](https://clerk.com/legal/subprocessors)
- [Convex: Auftragsverarbeitungsvertrag](https://www.convex.dev/legal/dpa)

Anbieterinformationen ersetzen weder den Abschluss noch die Prüfung der für das
konkrete Kundenkonto geltenden Verträge. Aus Standarddokumenten wurde keine
bereits wirksame Vereinbarung oder konkrete Speicherfrist abgeleitet.
