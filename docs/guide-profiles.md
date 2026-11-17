# Beschriftete Schutzbereichsprofile (N08)

Im Viewer öffnet **Schutzbereiche** die lokale Profilsammlung. Zuerst mit den
vorhandenen View-Befehlen Guides anlegen oder importieren. Alle aktuellen Guides
lassen sich mit Name, Plattform, Normalbeitrag/Werbung und eigenem Prüfdatum
speichern. Das Pixelformat stammt unverändert aus der Quellkomposition.

Zum Wiederverwenden die Zielkomposition öffnen, ein Profil wählen, das Ergänzen
separat bestätigen und auslösen. Profil und Ziel müssen exakt dieselbe Breite und
Höhe haben. Vorhandene Guides bleiben erhalten; erneute Anwendung ergänzt erneut
dieselben Linien. Eine Undo-Aktion nimmt die Ergänzung zurück, Redo stellt sie
wieder her. Pixel- und Prozentwerte behalten ihre Einheit. Die Linien erscheinen
als reine Viewer-Überlagerung, auch über laufenden Vorschauframes; gerenderte
Inhalte und Export werden dadurch nicht geändert.

## Daten und Grenzen

- `view.guideProfile {comp,profile?}` liest/validiert das bestehende
  `view.exportGuides`-Dokument (`l8engineGuides`, `width`, `height`, `guides`) und
  liefert `{comp,revision,document}`. Der bisherige Dateiimport/-export bleibt
  verwendbar; es gibt keinen zweiten Guide-Dateityp.
- `view.applyGuideProfile {comp,profile,expectedRevision,confirmAppend:true}`
  verlangt die ausdrücklich angegebene aktive Komposition und die aktuelle native
  Revision. Vollständige Prüfung vor einem einzigen `s.edit`; kein Ersetzen.
  `comp.info.guides` versorgt die vorhandene React-Canvas-Überlagerung.
- Lokaler Schlüssel `l8editor:guide-profiles`, Version 1, maximal20 Profile und
  256000 Zeichen. Name1–48, Plattform1–64 Zeichen, gültiges Kalenderdatum
  `YYYY-MM-DD`; keine automatische Datums-/Plattformbestätigung. Pro Profil1–128
  Linien innerhalb0–100% bzw. des Formats, Ziel insgesamt maximal512 Linien.
  Keine Skalierung auf andere Formate und keine automatische Rechteckprüfung.
- Beschädigte/alte Daten bleiben erhalten und blockieren weitere Speicherung.
  Keine automatische Reparatur, Migration oder Überschreibung. Keine
  Bearbeitungs-/Löschverwaltung und kein Profil-Dateiimport/-export oder Cloud-Sync.
  Die vorhandenen Guide-Dateien transportieren Linien/Format; Profilbeschriftungen
  bleiben in dieser lokalen Bibliothek und werden nicht in Projektdateien kopiert.
- Projekt-/Kompositions-/Revisionswechsel verwerfen Auswahl und Zustimmung;
  verspätete Antworten werden nicht übernommen. Externe Bibliotheksänderungen
  werden berücksichtigt und vor Anwendung erneut gelesen.
- Plattform und Prüfdatum sind eigene Teamangaben. Keine aktuelle Plattformnorm,
  Geräteabdeckung, automatische Schutzprüfung oder universelle Platzierungsgarantie.

## Verifikation am 17.11.2026

45 Frontendtests in7 Dateien: Schema/Persistenz, Formatgrenzen, alte/defekte Daten,
Speicherfehler, explizite Zustimmung, Projekt-/Ziel-/Revisionswechsel, überholte
Antworten, Fehler/Abbruch, Overlay und bestehende Canvas-/Editor-/Sync-Verträge.
Native Prüfungen mit `CARGO_BUILD_JOBS=2`: sechs neue Profiltests sowie sieben
vorhandene Guide-Regressionen (Import/Export/Overwrite, Prozent/Legacy,
Verschieben/Undo, Snapping, Kompositionsskalierung). Ein gemeinsames synthetisches
JSON-Profil wird in TypeScript und Rust geprüft; Undo/Redo und Project-JSON-Roundtrip
sind nativ geprüft. Typecheck, Rustformatierung und lokaler Bundlebuild mit
synthetischen Dienstwerten bestanden; bestehende Warnung zum großen JS-Chunk bleibt.

Browser: `tests/browser/guide-profiles.html` nutzt echte Viewer-/Profilkomponenten
mit synthetischer IPC. Lokal gespeichert, an eine andere Komposition ausgewählt,
separat bestätigt und mit Tab/Enter ausgelöst: eine bestehende plus drei ergänzte
Linien sichtbar. Nach Projektwechsel blieb das lokale Profil verfügbar, ohne alte
Zustimmung. Hell1000px und Dunkel390px geprüft; Headerüberlagerung korrigiert,
Dokumentbreite390px. Screenshots unter `docs/screenshots/n08-guide-profiles-*.png`.

Keine echte Desktop-/IPC-GUI-Abnahme, keine gesamte Rust-/Frontend-Suite,
Windows-/Wasm-/Codec-Matrix oder Plattform-/Geräteprüfung ausgeführt. Die früheren
F06-/UI-Handoffs und nativen Abnahmegrenzen bleiben offen.
