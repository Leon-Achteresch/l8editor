# L8 Editor Beta: Installation für Tester

Die Beta steht nur Konten mit einer `@common-solutions.de`-Adresse offen.
Den Installer erhältst du intern (Teams/SharePoint). Updates kommen danach
automatisch in der App unter „App & Updates“.

| System | Datei |
| --- | --- |
| macOS Apple Silicon (M1 und neuer) | `L8 Editor_<Version>_aarch64.dmg` |
| macOS Intel | `L8 Editor_<Version>_x64.dmg` |
| Windows | `L8 Editor_<Version>_x64-setup.exe` |
| Linux | `.AppImage` oder `.deb` |

## macOS

Die Beta ist nicht von Apple notarisiert. Nach dem Kopieren nach „Programme“:

1. App per Rechtsklick → „Öffnen“ starten und bestätigen. Falls macOS nur
   „In den Papierkorb legen“ anbietet: Systemeinstellungen → Datenschutz &
   Sicherheit → „Dennoch öffnen“.
2. Meldet macOS „beschädigt“, einmalig im Terminal ausführen:
   `xattr -dr com.apple.quarantine "/Applications/L8 Editor.app"`

## Windows

Der Installer ist nicht signiert. Bei „Der Computer wurde durch Windows
geschützt“ auf „Weitere Informationen“ → „Trotzdem ausführen“ klicken.

## Anmelden

Mit der Firmen-E-Mail-Adresse anmelden oder registrieren. Andere Konten sehen
„Kein Zugang zur Beta“; dann abmelden und mit der Firmenadresse erneut anmelden.

## Feedback

Fehler und Wünsche bitte mit Version (unter „App & Updates“), Betriebssystem
und kurzen Schritten zum Nachstellen an Leon Achteresch melden.
