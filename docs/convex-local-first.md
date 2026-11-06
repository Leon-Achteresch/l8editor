# Convex und lokale Projekte

Convex hält den bestätigten Datenstand pro angemeldetem Konto. Die Engine bearbeitet
Projekte weiterhin lokal. Importierte Medien, Render-Ergebnisse und Vorschau-Caches
bleiben auf dem Gerät; Projektstände enthalten ihre lokalen Medienreferenzen.
Zusammenarbeit und Live-Übernahme fremder Änderungen sind nicht aktiviert.

## Speicherung

Nach erfolgreichen Editorbefehlen wird das vollständige Engine-Projektformat in
IndexedDB gespeichert. Auch unbenannte Projekte erhalten eine stabile ID. Eine
separate Referenz merkt sich das zuletzt aktive Projekt. Erst nach erfolgreicher
lokaler Speicherung darf ein Stand zur Cloud gelangen. Die bestehende
Projektübersicht zeigt die lokal verfügbaren Convex-Projekte ebenfalls an.

Eine Warteschlange bündelt Änderungen und versucht alle zehn Sekunden sowie beim
Wiederverbinden den Upload. Kleine Einstellungen liegen in Convex-Dokumenten;
Projektdateien in Convex Storage. Uploads sind auf 100 MB begrenzt. Medien werden
nicht hochgeladen. Engine-Einstellungen und Tastaturbelegungen werden getrennt
von Projekten gespeichert, ebenso Theme, Panelgrößen und Bibliotheksfavoriten.
Das Öffnen eines älteren Projekts setzt die globalen Einstellungen nicht zurück.

Jede Änderung besitzt eine Operations-ID und eine bestätigte Basisrevision.
Ausgehende Uploads werden vor dem Senden lokal protokolliert. Nach einem Absturz
oder einer verlorenen Antwort wird genau diese Operation wiederholt, auch wenn
inzwischen weitere lokale Änderungen existieren. Neuere Änderungen bleiben dann
für den folgenden Upload vorgemerkt. Servermutationen prüfen die Kontoidentität,
auch bei einem Kontowechsel während einer wartenden Anfrage.

## Start und Konflikte

Der erste Start benötigt eine erfolgreiche Anmeldung und Profilprüfung. Ein schon
verifiziertes, weiterhin bei Clerk angemeldetes Konto kann bei einem vom Browser
als offline erkannten Start lokal öffnen. Ein ausdrücklich abgelehnter
Profilzugriff widerruft diese lokale Freigabe. Es werden keine Tokens dafür
zusätzlich gespeichert.

Beim Start erhält der Cloud-Abruf ein kurzes Zeitfenster von 750 ms. Danach wird
der lokale Stand geöffnet. Später eintreffende Antworten dürfen die Versionsbasis
bereits geöffneter lokaler Dokumente nicht verändern. Weitere heruntergeladene
Projekte erscheinen in der Projektübersicht. Für Downloads ist eine Verbindung
notwendig; bereits lokal gespeicherte Projekte funktionieren offline.

Veraltete Schreibversuche werden abgewiesen und lokal behalten. Konflikte werden
als Fehler gemeldet; es gibt derzeit keine Oberfläche zum Zusammenführen oder
expliziten Auflösen konkurrierender Änderungen. Nicht gleichzeitig auf mehreren
Geräten am selben Projekt arbeiten. Das ist keine kollaborative Sitzung.

## Betrieb und Prüfung

Die Schema- und Funktionsänderungen müssen mit dem bestehenden Convex-Workflow
auf das Ziel-Deployment übernommen werden (`bunx convex dev --once` für das
konfigurierte Entwicklungsbackend). Produktiv benötigt die App weiterhin eine
passende Clerk-/Convex-Konfiguration. In der Entwicklung muss für den
Cloud-Abgleich `VITE_REQUIRE_AUTH=true` gesetzt sein; der bestehende
Entwicklungsmodus ohne Anmeldung startet keinen kontogebundenen Cloud-Abgleich.

Automatisierte Tests decken Kontoisolation, Versionskonflikte, Storage-Besitz,
Blob-Ersetzung, lokale Warteschlange, Absturz-/Retry-Verhalten, Kontowechsel,
Wiederherstellung und das Öffnen mehrerer Projekte ab. Rust-Tests prüfen den
verlustfreien Engine-Roundtrip und die unveränderte Sitzung nach ungültigen Daten.
Ein echter Desktop-Durchlauf mit Anmeldung, Offline-Umschaltung und erneutem
Online-Abgleich sowie eine Screenshot-Prüfung bleiben zusätzlich erforderlich.
