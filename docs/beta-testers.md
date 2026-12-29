# L8 Editor Beta: Installation für Tester

Den Installer erhältst du aus den
[GitHub Releases](https://github.com/Leon-Achteresch/l8editor/releases).
Der Editor startet direkt, ohne Konto. Updates installiert die App selbst.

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

## Feedback

Fehler und Wünsche bitte mit Version (unter Einstellungen → „Updates & System“), Betriebssystem
und kurzen Schritten zum Nachstellen als
[GitHub-Issue](https://github.com/Leon-Achteresch/l8editor/issues) melden
oder im Editor über den KI-Chat vorbereiten.
