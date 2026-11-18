# L8 Editor Beta: Installation für Tester

Den Installer erhältst du aus den
[privaten GitHub Releases](https://github.com/Leon-Achteresch/l8editor/releases).
Der Editor startet direkt. Automatische Updates aktivierst du einmalig unter
**App & Updates** mit einer freigegebenen E-Mail-Adresse.

| System | Datei |
| --- | --- |
| macOS Apple Silicon (M1 und neuer) | `l8editor_<Version>_aarch64.dmg` |
| macOS Intel | `l8editor_<Version>_x64.dmg` |
| Windows | `l8editor_<Version>_x64-setup.exe` |
| Linux | `.AppImage` oder `.deb` |

## macOS

Die Beta ist nicht von Apple notarisiert. Nach dem Kopieren nach „Programme“:

1. App per Rechtsklick → „Öffnen“ starten und bestätigen. Falls macOS nur
   „In den Papierkorb legen“ anbietet: Systemeinstellungen → Datenschutz &
   Sicherheit → „Dennoch öffnen“.
2. Meldet macOS „beschädigt“, einmalig im Terminal ausführen:
   `xattr -dr com.apple.quarantine "/Applications/l8editor.app"`

## Windows

Der Installer ist nicht signiert. Bei „Der Computer wurde durch Windows
geschützt“ auf „Weitere Informationen“ → „Trotzdem ausführen“ klicken.

## Updates aktivieren

Unter **App & Updates** die freigegebene E-Mail-Adresse eingeben und den sechsstelligen Code aus der E-Mail
bestätigen. Die Vergleichswörter müssen mit der Anzeige in der App übereinstimmen.
Ein neues Konto wird automatisch erstellt. Andere Konten erhalten keinen
Update-Zugang; dann abmelden und mit der freigegebenen Adresse erneut anmelden.

## Feedback

Fehler und Wünsche bitte mit Version (unter „App & Updates“), Betriebssystem
und kurzen Schritten zum Nachstellen an Leon Achteresch melden.
