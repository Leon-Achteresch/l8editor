# Paketkanäle

Die Manifeste hier und in `Casks/` beschreiben einen veröffentlichten Release.
Sie werden erzeugt, nicht von Hand bearbeitet:

```sh
bun scripts/update-packaging.mjs          # neuester Release
bun scripts/update-packaging.mjs v1.5.0   # bestimmter Release
```

Nach jedem Release trägt der Workflow „Desktop release“ die neuen Manifeste
selbst auf `development` ein. Von Hand ist das Skript nur zur Reparatur nötig.

Das Skript liest Dateinamen und SHA-256-Werte über die GitHub-CLI. Es reicht
nichts ein. `.github/workflows/packaging.yml` installiert, startet und entfernt
die App über jeden Kanal.

| Kanal | Datei | Stand |
| --- | --- | --- |
| Scoop | `scoop/l8editor.json` | Direkt aus diesem Repository nutzbar, ab dem Release nach 1.5.0 |
| Homebrew | `../Casks/l8editor.rb` | Direkt aus diesem Repository als Tap nutzbar |
| Arch Linux | `aur/PKGBUILD` | Lokal mit `makepkg -si`, nicht im AUR eingereicht |
| Flatpak | `flatpak/com.leon.l8editor.yml` | Lokal mit `flatpak-builder`, nicht bei Flathub eingereicht |
| winget | `winget/` | Nicht bei `microsoft/winget-pkgs` eingereicht |

Der Installer ist nicht signiert. Bei winget fragt Windows deshalb vor dem
Start nach, auch mit `--silent`. Die CI schaltet diese Abfrage mit
`SEE_MASK_NOZONECHECKS` ab, weil dort niemand bestätigen kann.

Scoop, Arch und Flatpak legen `managed-by-package-manager` neben die
App-Datei. Damit schaltet l8editor den eingebauten Updater ab, und Updates
kommen nur über den Paketmanager. Release 1.5.0 kennt diese Datei noch nicht
und würde bei Scoop eine zweite Installation anlegen. Deshalb nennt das README
Scoop und Arch erst, wenn die Manifeste auf einen neueren Release zeigen:

```powershell
scoop install https://raw.githubusercontent.com/Leon-Achteresch/l8editor/development/packaging/scoop/l8editor.json
```

Die Adresse zeigt auf `development`, weil die Manifeste erst nach einem Release
entstehen und auf `main` deshalb eine Version zurückliegen.

Für Flathub muss die App-Kennung zu einer eigenen Domain oder zu
`io.github.leon_achteresch` passen. `com.leon.l8editor` erfüllt das nicht.
