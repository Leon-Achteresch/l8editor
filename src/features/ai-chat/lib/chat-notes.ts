export const UNDONE_NOTE = "[Hinweis von l8editor: Der Nutzer hat deine letzte Antwort rückgängig gemacht. Lies den Stand neu.]";
export const CHANGED_NOTE = "[Hinweis von l8editor: Der Nutzer hat Antworten von dir rückgängig gemacht oder wiederhergestellt. Lies den Stand neu.]";
export const STOPPED_NOTE = "[Hinweis von l8editor: Der Nutzer hat diese Antwort gestoppt. Führe die Bitte davor nicht weiter aus, außer er verlangt es.]";
export const NOTE_LABELS: ReadonlyMap<string, string> = new Map([[UNDONE_NOTE, "Zurückgenommen"], [STOPPED_NOTE, "Gestoppt"]]);
export const SUPERSEDED = "Nicht angelegt. Der Nutzer antwortet stattdessen mit der folgenden Nachricht.";
export const CONTINUE_REQUEST = "Mach bitte weiter.";
export const CANCELLED = "Anfrage abgebrochen.";
