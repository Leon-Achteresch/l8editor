import { errorMessage } from "@/lib/error-message";

const REASONS: Record<string, string> = {
  NotAllowedError: "Kein Zugriff auf das Mikrofon. Erlaube l8editor den Zugriff in den Systemeinstellungen.",
  SecurityError: "Kein Zugriff auf das Mikrofon. Erlaube l8editor den Zugriff in den Systemeinstellungen.",
  NotFoundError: "Kein Mikrofon gefunden. Schließe eins an und versuche es noch einmal.",
  NotReadableError: "Das Mikrofon wird gerade von einem anderen Programm benutzt.",
  EncodingError: "Die Aufnahme war leer oder unlesbar.",
};

export function recordingError(cause: unknown) {
  const name = typeof cause === "object" && cause !== null && "name" in cause ? String(cause.name) : "";
  return REASONS[name] ?? errorMessage(cause, "Die Aufnahme ist fehlgeschlagen.");
}
