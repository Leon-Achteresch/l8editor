import { invoke, isTauri } from "@tauri-apps/api/core";
import type { AuthUser, EmailChallenge, NativeAuthConfig } from "../types/native-auth";

export const nativeAuthConfig: NativeAuthConfig = {
  projectId: import.meta.env.VITE_APPWRITE_PROJECT_ID ?? "",
  endpoint: import.meta.env.VITE_APPWRITE_ENDPOINT ?? "",
  convexSite: import.meta.env.VITE_CONVEX_SITE_URL ?? (import.meta.env.VITE_CONVEX_URL ?? "").replace(/\.convex\.cloud$/, ".convex.site"),
};
export const nativeAuthConfigured = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(nativeAuthConfig.projectId)
  && /^https:\/\/(?:[a-z0-9-]+\.)?cloud\.appwrite\.io\/v1$/.test(nativeAuthConfig.endpoint);

export async function authCommand<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!isTauri()) throw new Error("AUTH_DESKTOP");
  return invoke<T>(command, { config: nativeAuthConfig, ...args });
}

export function readAuthUser(value: unknown): AuthUser | null {
  if (value === null) return null;
  if (!value || typeof value !== "object") throw new Error("AUTH_REQUEST");
  const user = value as Record<string, unknown>;
  if (typeof user.id !== "string" || !user.id || typeof user.subject !== "string" || !user.subject || typeof user.email !== "string" || typeof user.emailVerified !== "boolean"
    || (user.name !== null && typeof user.name !== "string") || (user.imageUrl !== null && typeof user.imageUrl !== "string")) {
    throw new Error("AUTH_REQUEST");
  }
  return { id: user.id, subject: user.subject, email: user.email, emailVerified: user.emailVerified, name: user.name, imageUrl: user.imageUrl };
}

const messages: Record<string, string> = {
  AUTH_DESKTOP: "Die Anmeldung ist in der installierten Desktop-App verfügbar.",
  AUTH_CONFIG: "Die Anmeldung ist nicht vollständig eingerichtet.",
  AUTH_STORAGE: "Der sichere Sitzungsspeicher ist nicht verfügbar. Bitte den Betriebssystem-Schlüsselbund entsperren und erneut versuchen.",
  AUTH_ACCESS: "Für dieses Konto ist die Beta nicht freigegeben. Bitte mit der freigegebenen Firmenadresse anmelden.",
  AUTH_CODE: "Der Code ist ungültig oder abgelaufen. Bitte erneut versuchen oder einen neuen Code anfordern.",
  AUTH_INPUT: "Bitte die Eingabe prüfen.",
  AUTH_RATE_LIMIT: "Zu viele Versuche. Bitte später erneut versuchen.",
  AUTH_EXPIRED: "Die Sitzung ist abgelaufen. Bitte erneut anmelden.",
  AUTH_NETWORK: "Keine Verbindung zum Anmeldedienst. Bitte erneut versuchen.",
};
export function authError(reason: unknown): string {
  const code = typeof reason === "string" ? reason : reason instanceof Error ? reason.message : "";
  return messages[code] ?? "Die Anmeldung konnte nicht abgeschlossen werden. Bitte erneut versuchen.";
}

export function readEmailChallenge(value: unknown): EmailChallenge {
  if (!value || typeof value !== "object") throw new Error("AUTH_REQUEST");
  const challenge = value as Record<string, unknown>;
  if (typeof challenge.email !== "string" || typeof challenge.phrase !== "string" || typeof challenge.expiresAt !== "string" || !Number.isFinite(Date.parse(challenge.expiresAt))) throw new Error("AUTH_REQUEST");
  return { email: challenge.email, phrase: challenge.phrase, expiresAt: challenge.expiresAt };
}
