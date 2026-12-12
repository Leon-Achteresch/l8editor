import type { EditorStage } from "@/types/editor-stage";

export const SUGGESTIONS: Record<EditorStage, readonly string[]> = {
  empty: [
    "Leg eine Komposition in 1080p mit dem Titel „Hallo“ an.",
    "Leg eine Hochformat-Komposition 1080 × 1920 mit 30 fps an.",
    "Leg eine quadratische Komposition 1080 × 1080 mit dunklem Hintergrund an.",
    "Leg eine 4K-Komposition mit 60 fps an.",
  ],
  comp: [
    "Füge unten mittig den Untertitel „Jetzt neu“ in 48 px hinzu.",
    "Blende den Titel in der ersten Sekunde von 0 auf 100 % Deckkraft ein.",
    "Mach den Titel doppelt so groß und prüf, ob er noch ins Bild passt.",
    "Stell die Komposition auf Hochformat 1080 × 1920 mit 25 fps um.",
  ],
  selection: [
    "Blende die Auswahl in der ersten Sekunde weich ein.",
    "Lass die Auswahl eine Sekunde später starten.",
    "Färbe die ausgewählte Ebene rot.",
    "Setz hier einen Keyframe für die Deckkraft dieser Ebene.",
  ],
};
