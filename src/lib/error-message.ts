import { z } from "zod";

export const INVALID_RESPONSE_MESSAGE = "Die Antwort hatte ein unerwartetes Format.";

export function errorMessage(cause: unknown, fallback: string) {
  if (cause instanceof z.ZodError) return `${INVALID_RESPONSE_MESSAGE}\n${z.prettifyError(cause)}`;
  if (cause instanceof Error && cause.message) return cause.message;
  if (typeof cause === "string" && cause) return cause;
  return fallback;
}
