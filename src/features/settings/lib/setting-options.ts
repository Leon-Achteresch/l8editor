export const START_SCREEN_OPTIONS = [
  { value: "welcome", label: "Startseite" },
  { value: "overview", label: "Projektübersicht" },
  { value: "last", label: "Letztes Projekt" },
] as const;

export const DENSITY_OPTIONS = [
  { value: "compact", label: "Kompakt" },
  { value: "comfortable", label: "Komfortabel" },
] as const;

export const MOTION_OPTIONS = [
  { value: "system", label: "Wie das System" },
  { value: "reduced", label: "Reduziert" },
] as const;

export const STUDIO_FONT_OPTIONS = [
  { value: "", label: "Standard" },
  { value: "Inter Variable", label: "Inter" },
  { value: "system-ui", label: "Schrift des Systems" },
] as const;

export const STUDIO_CODE_FONT_OPTIONS = [
  { value: "", label: "Standard" },
  { value: "Consolas", label: "Consolas" },
  { value: "Cascadia Code", label: "Cascadia Code" },
] as const;

export const WHEEL_OPTIONS = [
  { value: "vertical", label: "Durch die Ebenen" },
  { value: "horizontal", label: "Durch die Zeit" },
] as const;

export const CLIP_START_OPTIONS = [
  { value: "start", label: "Am Anfang" },
  { value: "playhead", label: "Am Abspielkopf" },
] as const;

export const LENGTH_OPTIONS = [
  { value: "comp", label: "Bis zum Ende" },
  { value: "seconds", label: "Feste Dauer" },
] as const;

export const AFTER_STOP_OPTIONS = [
  { value: "stay", label: "Abspielkopf bleibt stehen" },
  { value: "return", label: "Zurück zum Startpunkt" },
] as const;

export const SKIP_OPTIONS = [
  { value: 0, label: "Alle Frames zeigen" },
  { value: 1, label: "Jeden zweiten zeigen" },
  { value: 2, label: "Jeden dritten zeigen" },
  { value: 3, label: "Jeden vierten zeigen" },
] as const;

export const UPDATE_OPTIONS = [
  { value: "install", label: "Automatisch installieren" },
  { value: "notify", label: "Nur Bescheid geben" },
  { value: "manual", label: "Nur von Hand suchen" },
] as const;
