# l8editor

Quelloffener Motion-Design- und Videoeditor für Windows, macOS und Linux.
Er läuft lokal auf deinem Rechner, ohne Konto und ohne Server.

![Editor mit Vorschau, Timeline und Eigenschaften](docs/screenshots/editor.png)

- **Bearbeiten** · Kompositionen, Ebenen, Text, Formen, Masken, Keyframes und
  Effekte in einer Timeline
- **Exportieren** · MP4 (H.264, HEVC, AV1), MOV (ProRes), WebM (VP9), GIF,
  PNG-Sequenz und Lottie
- **KI-Studio** · Video im Chat beschreiben oder einsprechen, Clips dazulegen,
  fertiges Video bekommen. Echtes 3D, Schnitt nach Sprache, Untertitel, Musik
- **Automatisieren** · KI-Chat mit eigenem Schlüssel oder lokalem Modell und
  MCP-Zugang für andere Programme
- **Lernen** · Führungen zeigen jeden Schritt direkt am Bedienelement, auf
  Wunsch passend zur eigenen Frage und auch ohne KI
- **Alles offen** · Der gesamte Code steht unter Apache-2.0. Ein Eigenbau hat
  alle Funktionen, ohne Lizenzschlüssel.

## Installieren

Alle Dateien liegen im
[neuesten Release](https://github.com/Leon-Achteresch/l8editor/releases/latest).
Die App lädt spätere Versionen selbst.

**Die Installer sind noch nicht signiert.** Windows und macOS warnen deshalb
beim ersten Start. Die Schritte unten zeigen, wie du die App trotzdem öffnest.
Prüfe vorher die [Prüfsumme](#download-prüfen), wenn du sichergehen willst.

### Windows 10 und 11 (x64)

1. `l8editor_<Version>_x64-setup.exe` herunterladen und starten.
2. Meldet SmartScreen „Der Computer wurde durch Windows geschützt“:
   **Weitere Informationen** → **Trotzdem ausführen**.

### macOS (Apple Silicon und Intel)

1. `l8editor_<Version>_aarch64.dmg` für Apple Silicon oder
   `l8editor_<Version>_x64.dmg` für Intel herunterladen.
2. Image öffnen und **l8editor** in den Ordner **Programme** ziehen.
3. App einmal öffnen und die Warnung schließen.
4. **Systemeinstellungen** → **Datenschutz & Sicherheit** → bei l8editor
   **Dennoch öffnen** wählen.

Mit [Homebrew](https://brew.sh), Schritt 3 und 4 bleiben nötig:

```sh
brew tap leon-achteresch/l8editor https://github.com/Leon-Achteresch/l8editor
brew install --cask leon-achteresch/l8editor/l8editor
```

### Linux (x64)

| System | Installieren |
| --- | --- |
| Debian 12, Ubuntu 22.04 und neuer | `sudo apt install ./l8editor_<Version>_amd64.deb` |
| Fedora | `sudo dnf install ./l8editor-<Version>-1.x86_64.rpm` |
| Andere (AppImage) | `chmod +x l8editor_<Version>_amd64.AppImage`, dann starten |

Scoop für Windows und ein Paket für Arch Linux sind vorbereitet und folgen mit
dem nächsten Release, siehe [Paketkanäle](packaging/README.md).

Startet das AppImage wegen FUSE nicht, hilft der Zusatz
`--appimage-extract-and-run`.

### Download prüfen

GitHub zeigt neben jeder Datei im Release die SHA-256-Prüfsumme. Sie muss mit
deiner Datei übereinstimmen:

```sh
Get-FileHash .\l8editor_<Version>_x64-setup.exe   # Windows PowerShell
shasum -a 256 l8editor_<Version>_aarch64.dmg      # macOS
sha256sum l8editor_<Version>_amd64.deb            # Linux
```

## Erste Schritte

1. l8editor starten und **Erste Schritte** wählen: Eine Führung bewegt mit dir
   einen Titel und speichert ihn als Video. **Demo entdecken** öffnet ein
   fertiges Projekt, **Neues Projekt** ein leeres.
2. Bilder, Videos und Ton im Bereich **Medien** über **Importieren …** laden.
3. Ebene in der Timeline wählen und rechts ihre Eigenschaften ändern.
4. Mit **Strg/Cmd + S** speichern und oben rechts über **Export** ausgeben.

Mehr dazu: [Canva verbinden](docs/canva.md) ·
[Untertitel importieren](docs/subtitle-import.md) ·
[3D-Szenen](docs/3d.md) ·
[Varianten einer Komposition](docs/composition-variants.md)

## Selbst bauen

### 1. Voraussetzungen

Überall nötig: [Git](https://git-scm.com), [Bun](https://bun.sh) und
[Rust über rustup](https://rustup.rs). Die passende Rust-Version installiert
rustup beim ersten Bau selbst.

**Windows** · Visual Studio Build Tools mit der Arbeitsauslastung
**Desktopentwicklung mit C++**. Darin müssen diese Bestandteile gewählt sein:

- **MSVC C++-Buildtools für x64/x86** (enthält Compiler, Linker und Bibliotheken)
- **Windows 11 SDK**

```powershell
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Meldet der Linker `LNK1104: msvcrt.lib`, fehlen die C++-Bibliotheken. Dann im
Visual Studio Installer **Ändern** wählen und beide Bestandteile nachinstallieren.

**macOS** · `xcode-select --install`

**Debian und Ubuntu**

```sh
sudo apt install git unzip build-essential curl wget file libwebkit2gtk-4.1-dev libxdo-dev libssl-dev librsvg2-dev libayatana-appindicator3-dev libasound2-dev
```

Andere Linux-Systeme: [Voraussetzungen von Tauri](https://v2.tauri.app/start/prerequisites/)
und zusätzlich die Entwicklungsdateien von ALSA.

### 2. Klonen und starten

```sh
git clone --branch development https://github.com/Leon-Achteresch/l8editor.git
cd l8editor
bun install --frozen-lockfile
bun run tauri dev
```

Der erste Start übersetzt die ganze Engine und dauert deutlich länger als
spätere Starts. `bun run dev` zeigt nur die Oberfläche im Browser, ohne Engine.

### 3. Installer bauen

```sh
bun run tauri build
```

Schlüssel oder Konten sind nicht nötig. Die Installer liegen danach unter
`src-tauri/target/release/bundle`. Ein Eigenbau aktualisiert sich nicht selbst,
weil ihm der Schlüssel für signierte Updates fehlt.

## Mitmachen

[CONTRIBUTING.md](CONTRIBUTING.md) erklärt den Ablauf,
[Aufbau des Projekts](docs/architecture.md) zeigt, wo was liegt.
Release-Ablauf und Paketkanäle: [Desktop-Releases](docs/desktop-releases.md) ·
[Paketkanäle](packaging/README.md).

## Lizenz

[Apache License 2.0](LICENSE). Enthaltene Software, Schriften und deren
Lizenzen: [NOTICE](NOTICE) und in der App unter **Lizenzen und Quellen**.
Name und Logo „l8editor“ sind offiziellen Builds vorbehalten, siehe
[TRADEMARK.md](TRADEMARK.md). Sicherheitslücken bitte wie in
[SECURITY.md](SECURITY.md) beschrieben melden.
