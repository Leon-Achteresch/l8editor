# N20 · Sol-Integration nach Opus

Der bestehende Such-/Plan-/Commandkern und die Gestaltung aus `1ffae077` bleiben
erhalten. Die Integration ergänzt eine gezielte Fokuskorrektur, eine Kontext-
Regression sowie reproduzierbare Browser- und isolierte native Testeinstiege.

## Fokus und Datenvertrag

`use-text-replace-focus.ts` bindet einen Fokuswunsch an die ausdrücklich gestartete
Suche oder Vorschau. Nach deren Abschluss fokussiert er den aktuellen Fehler oder
Ergebnisbereich. Hat der Nutzer inzwischen ein anderes Control fokussiert, bleibt
dieses erhalten. Radix kann nach Deaktivieren des Suchbuttons den Fokus auf den
Dialog zurücksetzen; dieser Rückfall zählt als weiterhin gültiger Aktionskontext.
Unmount bei Projekt-/Revision-/Compinventarwechsel verwirft den Fokuswunsch.
Kein Timer, keine Text-/Projektmutation im Effect. Beim Tippen eines anderen Ersatztexts bleibt
der Eingabefokus erhalten, obwohl die alte Vorschau verschwindet.

Der Launcher verwirft Öffnung und Apply-Sperre beim Kontextwechsel dauerhaft.
Auch die Rückkehr zum vorherigen Compinventar öffnet keinen alten Plan wieder.
Die vorhandenen Generation-/Revision-/Dirty-/Busy-/Late-Response-/Apply-Locks,
TanStack Queries und strengen vollständigen TextDoc-/Stil-/Numeric-Wire-Schemas
wurden beibehalten. Kein neuer Such- oder Ersetzungsalgorithmus.

Leeres Ersatzfeld bedeutet weiterhin **nicht gesetzt**. Nur der bewusste Schalter
**Leerer Ersatz · löschen** stellt einen leeren Ersetzungstext ein. Ausschalten
kehrt zu nicht gesetzt zurück; ein neuer Plan und eine neue Gesamtzustimmung sind
nötig. Text-/Ersatz-/Comp-/Trefferwechsel entziehen alte Pläne und Zustimmung.
No-op enthält keinen Applybutton und erzeugt nativ keine History.

## Eigene Prüfungen · 17.11.2026

- `bun run test src/editor/project src/editor/inspector
  src/editor/hooks/use-editor.test.ts src/editor/hooks/use-editor-project-switch.test.ts
  --maxWorkers=2`: **220 Tests / 33 Dateien**. Sechs neue Verhaltensregressionen:
  Fehlerfokus/Retry, kein Fokusdiebstahl/alte Projektantworten, expliziter
  Löschmoduswechsel/einmaliger Apply, kein Wiederöffnen alter Compkontexte,
  Radix-Dialogrückfall und fortgesetzte Eingabe beim Entziehen eines Plans.
- Native Engine `cmd::text_replace`, offline/locked, zwei Cargojobs und zwei
  Testthreads: **10 Tests** einschließlich neuem echten 128-Ebenen-/200-Treffer-
  Grenzfall. Vollständige Quelle/Plan rein lesend, No-op ohne Revision/History,
  alle 128 Ziele in einem Schritt ändern, genau ein Undo/Redo. Die bestehenden
  Stil-/Keys-/Expressions-/Abbruch-/Stale-/Projekt-/Serialisierungs- und
  JavaScript-Zahlenroundtrip-Verträge bleiben grün.
- `bun run typecheck` und `bun run build` mit synthetischen Dienstwerten bestanden;
  bestehende große JS-Chunkwarnung. Browserfixtures zusätzlich per temporärer
  TypeScript-Konfiguration samt `vite/client`-/Node-Typen geprüft. Rustfmt und
  vollständige eigene Diffprüfung vor Commit. Die 1401 Opustests sind historisch;
  keine erneute vollständige Suite behauptet.

## Tatsächlicher Browserweg und Messung

T3 `preview_status` zuerst; eigener Inkognito-Tab, eigener Vite auf Port1437.
Bestehende echte Projektpanel-/Dialogkomponenten, ausdrücklich synthetische IPC.
Suchfehler ausgelöst und `document.activeElement.getAttribute("role") === "alert"` geprüft, Retry
fokussiert Suchtreffer. Periode-/Loopfunktionen wurden nicht bearbeitet.
Einen konkreten Treffer wählen, Plan prüfen; Tab/Space/Tab/Tab/Enter bestätigt
und übernimmt genau diese Ersetzung. Nicht gewählte Vorkommen bleiben erhalten.
Projektwechsel leert Auswahl/Suchtext/Plan/Zustimmung. Escape bricht ohne Mutation
ab. Hell/breit1000×900 und dunkel/schmal390×900 visuell geprüft: Umbruch, Abstände,
Fokusindikator, feste Aktionsleiste und kein horizontaler Überlauf.

`tests/browser/text-replace.html?large` erzeugt genau **128 Textebenen / 200
unterstützte Treffer**: 72 Dokumente mit zwei, 56 mit einem Vorkommen von `Sale`.
Alle 128 Dokumente liegen unter den bestehenden Byte-/Stilgrenzen. Keine neuen
Produktgrenzen, automatische Auswahl oder Virtualisierung. Die echte native
Regression prüft denselben Mengenumfang mit kanonischen Session-Textdokumenten.

Lokaler einzelner Developmentlauf bei1000×900, keine CPU-/Netzwerkdrosselung:

| Aktion | Methode | Gemessen |
| --- | --- | ---: |
| Suche → angezeigte 200 Treffer | Klickzeit `performance.now()`, MutationObserver bis200 Hitkomponenten, anschließend zwei requestAnimationFrame | 179,7 ms |
| Reactarbeit für die Suche | Fixture-React.Profiler, fünf Commits bis sichtbarem Ergebnis, actualDuration summiert | 109,3 ms; größter Commit67,0 ms |
| Einen Treffer umwählen → DOM bestätigt | Klick-Capture bis MutationObserver auf `aria-checked` | 69,4 ms |
| Reactarbeit dieses Auswahlwechsels | Profiler bis Attributmutation, actualDuration summiert | 60,6 ms |

Ein früher Auswahl-Klick→zwei-rAF-Wert lag bei rund2005ms während gleichzeitig
native Desktopbedienung stattfand. Er wird ausdrücklich **nicht** als reine
React-Renderzeit interpretiert. Die Attributmessung trennt davon den DOM-Abschluss.
Keine Benchmarkserie, Produktionsmessung, FPS-/Geräte- oder allgemeine Reaktions-
garantie. Home/End im fokussierten Ergebnisbereich geprüft: End bis scrollTop
15108,5 bei15706px Inhalt/598px Sichtbereich, Home zurück auf0. Tab erreicht
konkrete Treffer. Smoothscroll muss vor dem Ablesen auslaufen.

## Echte isolierte Tauri-/IPC-Abnahme

Desktopbuild CPU-begrenzt lokal erstellt, anschließend mit ausschließlich temporärem
`TAURI_CONFIG` für `com.leon.l8editor.n20integration` und Dev-URL
`http://localhost:1437/tests/browser/text-replace-native.html` gebaut. Eigenes
`L8N20Integration.app` unter dem ignorierten Targetverzeichnis registriert und mit
`agent-desktop` gestartet. `L8ENGINE_CONFIG_DIR=/tmp/l8-n20-isolated-config`, eigene
Tauri-Appkennung/Profilablage. Keine normale Appinstanz, Anmeldung, Wiederherstellung,
Projektdatei oder Cloud-/Produktionsmutation.

Der neue Development-Testeinstieg prüft `getIdentifier()`, `import.meta.env.DEV`
und eine ungespeicherte Session. Er erzeugt ausschließlich zwei synthetische
160×90-/25fps-Kompositionen mit je `Sale 🌿 Sale`. Ein HMR-Wiederanschluss akzeptiert
nur diese beiden bekannten In-Memory-Comps mit je einer Ebene. Unbekannte Projekte
werden abgewiesen. Kein Mock: Quell-/Planqueries über den normalen `engineCall`/
Tauri-Invokepfad, Apply/Undo/Redo über vorhandenes `l8.editorUpdate`, echte Engine-
Ownerthread-Session und aktuelle Snapshotantworten. Der Testeinstieg ist kein
zweiter Produkteditor und kein Ersatz für den vollständigen App-/Sync-Lifecycle.

Im nativen WebView tatsächlich bedient:

1. Projektpanel → Text finden → beide Comp-IDs ausdrücklich wählen → `Sale` suchen.
2. Jeweils ersten von zwei Treffern wählen, `Sommer` eingeben und vollständigen Plan
   prüfen: zwei von vier Treffern, zwei Textebenen. Ergebnisregion nativ fokussiert.
3. Separate Gesamtzustimmung, Apply. Ein Undo stellt **beide** Texte auf
   `Sale 🌿 Sale`; Redo liefert **beide** `Sommer 🌿 Sale`. Nicht gewählte zweite
   Vorkommen bleiben erhalten. Native Abfrage zeigt weiterhin `Inter / Regular`.
4. Dialog erneut ohne vorausgewählte Ziele geöffnet, stabiles Escape schließt ihn.
   Sofortiges Escape während Öffnungsübergang wurde nicht als abgeschlossener
   Abbruch gewertet; anschließend Zustand gelesen und nach Übergang bestätigt.
5. Aktuelle native Screenshots auf UI-Fontdarstellung, sichtbare Text-/Emojiwerte,
   Abstand und Ausrichtung geprüft. Kein umfassender typografischer Pixelvergleich.

Der erste leere Sessioncheck lehnte den Standard-Rootordner ab; auf ausschließlich
Ordner bzw. die eigenen zwei Testcomps begrenzt korrigiert. Ein Fixture-HMR nach
Apply erforderte einen ausdrücklich geschützten Wiederanschluss; danach wurden
Undo/Redo über dieselbe erhaltene Engine-Session beobachtet.

Der erste Offline-Desktopbuild löste fünf bereits vorhandene transitive Pakete auf
lokal gecachte ältere Versionen auf. Diese ausschließlich erzeugte Änderung an
`src-tauri/Cargo.lock` wurde nach den Builds exakt auf die saubere Baseline
zurückgeschrieben. Keine Dependency-/Lockfileänderung Bestandteil des Commits.
Die Engine-Vertragstests liefen separat mit dem unveränderten Engine-Lockfile.

Eigener Desktopprozess nach Abnahme geschlossen, eigene Appregistrierung entfernt;
eigener T3-Tab/Vite beendet, temporäre Vite-/Typecheckkonfigurationen entfernt.
Die fünf `docs/screenshots/n20-integration-*.png` sind eigene aktuelle Nachweise.

## Verbleibender Umfang

N20s statischer direkter Comp-/Einzelstil-Schnitt bleibt bestehen. Rekursion,
Textkeys, Expressions/Animatoren und Mehrstil-/Absatzgrenzersetzung sind weiterhin
offen. Keine komplette Native-/Host-/Frontend-/Release- oder Plattformmatrix,
kein vollständiger normaler Editor-/Auth-/Sync-Lifecycle, keine allgemeine Font-/
Glyphen-/Layout-/Renderpixelabnahme. Die native Aussage gilt nur für den hier
isoliert geprüften ProjectWorkspace-/Dialog-/Tauri-/Sessionweg.

N18-/N02-/N01-/N06-/F06-Handoffs und alle bisherigen Portfolio-/Plattformgrenzen
bleiben offen. Dieses Integrationspaket ist kein Gesamtabschluss; nächste Arbeit
bestimmt ausschließlich der Controller.
