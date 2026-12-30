import type { SettingText } from "../types/setting";

export const SETTINGS = {
  "general.startScreen": { section: "general", title: "Beim Start", description: "Was l8editor nach dem Öffnen zeigt.", keywords: "startverhalten projektübersicht letztes projekt" },
  "general.undoLevels": { section: "general", title: "Rückgängig-Schritte", description: "Weniger Schritte sparen Arbeitsspeicher.", keywords: "undo verlauf strg z", engine: true },
  "general.collaboration": { section: "general", title: "Gemeinsam bearbeiten", description: "Experimentell: nur mit Personen nutzen, denen du vertraust. Mehrere im selben Netzwerk arbeiten an einem Projekt. Nach dem Einschalten unter „Datei“ zu finden.", keywords: "zusammenarbeit zusammen kollege kollegin live team kollaboration mehrspieler cursor figma einladen beitreten" },
  "general.settingsFile": { section: "general", title: "Einstellungen sichern", description: "Ohne API-Keys, Lizenz und Ordnerpfade.", keywords: "exportieren importieren übertragen datei anderer pc" },
  "general.resetAll": { section: "general", title: "Alles zurücksetzen", description: "Tastenkürzel, Projekte, API-Keys und Lizenz bleiben.", keywords: "standard werkseinstellung" },

  "appearance.theme": { section: "appearance", title: "Erscheinungsbild", keywords: "thema hell dunkel system dark light mode" },
  "appearance.scale": { section: "appearance", title: "Größe der Oberfläche", keywords: "ui zoom schrift größer kleiner schriftgröße skalierung prozent" },
  "appearance.density": { section: "appearance", title: "Dichte", description: "Abstände und Höhe der Bedienelemente im Editor.", keywords: "kompakt komfortabel" },
  "appearance.motion": { section: "appearance", title: "Bewegung", description: "Reduziert schaltet Übergänge der Oberfläche ab.", keywords: "animation reduzierte bewegung barrierefrei" },
  "appearance.explainTerms": { section: "appearance", title: "Begriffe beim Zeigen erklären", description: "F1 öffnet alle Begriffe.", keywords: "glossar hilfe tooltip fachwort anfänger" },

  "appearance.studioFont": { section: "appearance", title: "Schrift", description: "Gilt nur im KI-Studio.", keywords: "schriftart typeface font family ki-studio chat inter" },
  "appearance.studioFontSize": { section: "appearance", title: "Schriftgröße", keywords: "ki-studio chat text größer kleiner pixel" },
  "appearance.studioCodeFont": { section: "appearance", title: "Schrift für Code", description: "Für Code in Antworten und den Text von Skills.", keywords: "ki-studio monospace dicktengleich programmieren" },
  "appearance.studioCodeSize": { section: "appearance", title: "Größe von Code", keywords: "ki-studio monospace pixel" },

  "project.format": { section: "project", title: "Format", description: "Gilt für neue Projekte und Kompositionen.", keywords: "auflösung hochformat quadrat full hd 4k breite höhe seitenverhältnis" },
  "project.frameRate": { section: "project", title: "Bildrate", keywords: "fps frames framerate" },
  "project.duration": { section: "project", title: "Dauer", keywords: "länge sekunden" },
  "project.background": { section: "project", title: "Hintergrund", keywords: "farbe" },
  "project.compactProjectFiles": { section: "project", title: "Kompakte Projektdateien", description: "Kleiner und schneller zu speichern, für Git schlechter lesbar.", keywords: "json dateigröße", engine: true },

  "timeline.snapping": { section: "timeline", title: "Einrasten", description: "Clips rasten an Schnitten und am Abspielkopf ein. Mit Alt kurz aussetzen.", keywords: "magnet snapping" },
  "timeline.wheel": { section: "timeline", title: "Mausrad", description: "Mit Strg zoomt das Mausrad immer.", keywords: "scrollen scrollverhalten horizontal vertikal zoom" },
  "general.createLayersAtCompStart": { section: "timeline", title: "Neue Ebenen beginnen", keywords: "startzeit zeitmarke anfang einfügen", engine: true },
  "import.stillFootage": { section: "timeline", title: "Dauer neuer Bilder", keywords: "standarddauer foto standbild sekunden", engine: true, also: ["import.stillSeconds"] },
  "timeline.textSeconds": { section: "timeline", title: "Dauer neuer Texte", keywords: "standarddauer titel sekunden" },

  "preview.spacebar.moveTimeToPreviewTime": { section: "playback", title: "Nach dem Stoppen", keywords: "zeitmarke abspielkopf leertaste zurückspringen", engine: true },
  "preview.spacebar.skip": { section: "playback", title: "Frames auslassen", description: "Hilft auf schwachen PCs. Der Export bleibt vollständig.", keywords: "überspringen flüssig leistung", engine: true },
  "preview.spacebar.preRoll": { section: "playback", title: "Vorlauf und Nachlauf", description: "Für den Vorschaubereich „Um aktuelle Zeit“.", keywords: "sekunden bereich umgebung", engine: true, also: ["preview.spacebar.postRoll"] },
  "playback.audioOutput": { section: "playback", title: "Ausgabegerät", keywords: "ton audio sound lautsprecher kopfhörer boxen" },
  "playback.viewer": { section: "playback", title: "Qualität, Bereich und Wiederholen", description: "Sitzt direkt unter der Vorschau.", keywords: "loop schleife auflösung vorschauoptionen halb viertel" },

  "storage.profile": { section: "storage", title: "Leistungsprofil", keywords: "schwacher pc schnell langsam ruckelt ruckeln laptop performance", also: ["preview.spacebar.resolution", "preview.spacebar.skip"] },
  "memory.ramReservedGb": { section: "storage", title: "Für andere Programme freihalten", keywords: "ram budget arbeitsspeicher", engine: true },
  "memory.layerCacheMb": { section: "storage", title: "Speicher für Ebenen", keywords: "ram budget cache arbeitsspeicher", engine: true },
  "memory.mediaCacheMb": { section: "storage", title: "Speicher für Medien", keywords: "ram budget cache arbeitsspeicher footage", engine: true },
  "memory.reduceCacheWhenLow": { section: "storage", title: "Bei knappem Speicher verkleinern", keywords: "ram automatisch", engine: true },
  "disk.diskCacheEnabled": { section: "storage", title: "Festplatten-Cache", description: "Merkt sich berechnete Ebenen und Audio auch nach einem Neustart.", keywords: "festplatte ssd zwischenspeicher", engine: true },
  "disk.diskCacheMaxGb": { section: "storage", title: "Größe des Caches", description: "Gilt einzeln für Ebenen und für Vorschaubilder.", keywords: "festplatte gigabyte limit", engine: true },
  "disk.diskCacheFolder": { section: "storage", title: "Cache-Ordner", keywords: "ort pfad laufwerk ssd", engine: true, also: ["disk.mediaCacheFolder", "disk.conformedMediaFolder"], local: true },
  "storage.clear": { section: "storage", title: "Cache leeren", description: "Projekte und Medien bleiben erhalten.", keywords: "löschen platz freigeben" },

  "autoSave.enabled": { section: "backup", title: "Automatisch sichern", description: "Legt Kopien an. Deine Projektdatei ändert nur Speichern.", keywords: "autosave speichern backup", engine: true },
  "autoSave.intervalMinutes": { section: "backup", title: "Abstand", keywords: "intervall minuten autosave", engine: true },
  "autoSave.maxVersions": { section: "backup", title: "Anzahl pro Projekt", description: "Danach wird die älteste Kopie ersetzt.", keywords: "versionen kopien", engine: true },
  "autoSave.folder": { section: "backup", title: "Ordner", keywords: "ort pfad", engine: true, also: ["autoSave.location"], local: true },
  "autoSave.saveOnRenderStart": { section: "backup", title: "Vor dem Export sichern", keywords: "rendern", engine: true },
  "startup.offerCrashRecovery": { section: "backup", title: "Nach einem Absturz fragen", description: "Bietet beim nächsten Start die letzte Sicherung an.", keywords: "wiederherstellung recovery absturz", engine: true },
  "backup.list": { section: "backup", title: "Sicherungen dieses Projekts", keywords: "wiederherstellen öffnen version" },

  "export.defaultOutputFolder": { section: "export", title: "Zielordner", keywords: "speicherort ausgabe pfad", engine: true, local: true },
  "export.formats": { section: "export", title: "Formate", keywords: "mp4 h264 hevc av1 prores webm gif png wav codec" },
  "export.resolution": { section: "export", title: "Auflösung", keywords: "original halb viertel" },
  "export.frameRate": { section: "export", title: "Bildrate", description: "Leer: wie die Komposition.", keywords: "fps" },
  "export.quality": { section: "export", title: "Renderqualität", keywords: "beste entwurf" },
  "export.bitrate": { section: "export", title: "Video-Bitrate", description: "Gilt für MP4.", keywords: "kbit dateigröße" },
  "export.proresProfile": { section: "export", title: "ProRes-Profil", keywords: "422 hq lt proxy" },
  "export.audio": { section: "export", title: "Audio", keywords: "ton einschließen" },
  "export.sampleRate": { section: "export", title: "Abtastrate", keywords: "khz audio ton" },
  "export.audioChannels": { section: "export", title: "Audiokanäle", keywords: "stereo mono ton" },
  "export.motionBlur": { section: "export", title: "Bewegungsunschärfe", keywords: "motion blur" },
  "export.transparency": { section: "export", title: "Transparenz", description: "ProRes, WebM und geeignete Bildsequenzen.", keywords: "alpha kanal freigestellt" },

  "shortcuts.preset": { section: "shortcuts", title: "Vorlage", keywords: "premiere after effects tastatur layout" },
  "shortcuts.list": { section: "shortcuts", title: "Tastenkürzel ändern", keywords: "tastatur konflikt belegen hotkey shortcut" },

  "mcp.profiles": { section: "mcp", title: "KI-Anbieter und API-Keys", description: "Wählst du direkt im KI-Chat.", keywords: "api key modell anbieter chatgpt claude" },
  "mcp.access": { section: "mcp", title: "MCP-Server", keywords: "zugang modus lesen bearbeiten clients" },
  "mcp.audit": { section: "mcp", title: "Aufrufe", keywords: "verlauf audit protokoll zugriffe" },

  "privacy.connections": { section: "privacy", title: "Verbindungen ins Internet", description: "Nur diese baut l8editor auf.", keywords: "datenschutz dsgvo netzwerk server telemetrie tracking offline cloud hochladen github chatgpt canva" },
  "privacy.files": { section: "privacy", title: "Projekte, Aufnahmen, Einstellungen und KI-Gespräche", description: "Als Dateien auf diesem Gerät. „Neues Gespräch“ im KI-Chat löscht das alte. Das Mikrofon läuft nur, wenn du auf „Aufnehmen“ klickst.", keywords: "daten gespeichert ordner chatverlauf mikrofon stimme" },
  "privacy.keys": { section: "privacy", title: "Schlüssel, Canva-Anmeldung und Lizenz", description: "Im Schlüsselbund deines Systems, nicht in Dateien.", keywords: "passwort api key token sicher" },
  "privacy.fonts": { section: "privacy", title: "Schriften von Google laden", description: "Die KI im KI-Studio darf freie Schriften dazuholen.", keywords: "google fonts schriftart download ki-studio" },
  "privacy.recent": { section: "privacy", title: "Zuletzt geöffnete Projekte", description: "Die Liste liegt nur auf diesem Gerät.", keywords: "verlauf leeren löschen" },

  "license.status": { section: "license", title: "l8editor Pro", keywords: "schlüssel aktivieren kaufen" },

  "updates.mode": { section: "desktop", title: "Neue Versionen", keywords: "update automatisch installieren benachrichtigen manuell" },
  "updates.status": { section: "desktop", title: "Version", keywords: "update suchen" },
  "updates.notes": { section: "desktop", title: "Was ist neu", description: "Neuerungen dieser und früherer Versionen.", keywords: "changelog versionshinweise änderungen release notes" },
  "system.runtime": { section: "desktop", title: "Laufzeit", keywords: "systemstatus architektur plattform" },
} as const satisfies Record<string, SettingText>;
