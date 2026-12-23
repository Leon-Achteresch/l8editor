import { z } from "zod";
import { redactSecrets, withoutQuotes } from "@/lib/redact-secrets";
import { describeError } from "./error-report";
import type { LoggedError } from "../types/error-log";

const STORAGE_KEY = "l8editor:errors";
const MAX_ENTRIES = 5;
const MAX_LENGTH = 1_500;
const MAX_RAW_LENGTH = 6_000;
const MAX_AGE_MS = 24 * 60 * 60 * 1_000;
const SAME_EVENT_MS = 1_000;
const SAME_PROJECT_MS = 10_000;
const HARMLESS = "ResizeObserver loop";
const logSchema = z.array(z.object({ at: z.number(), message: z.string(), count: z.number(), cleaned: z.boolean() }));
let onRecorded = () => {};

export function recentErrors(now = Date.now()): LoggedError[] {
  try {
    const entries = logSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"));
    return entries.success ? entries.data.filter((entry) => now - entry.at < MAX_AGE_MS) : [];
  } catch {
    return [];
  }
}

export function recordError(error: unknown, now = Date.now()) {
  const message = redactSecrets(describeError(error).slice(0, MAX_RAW_LENGTH)).slice(0, MAX_LENGTH).trim();
  if (!message || message.includes(HARMLESS)) return;
  const entries = recentErrors(now);
  const same = entries.find((entry) => entry.message === message);
  if (same && now - same.at < SAME_EVENT_MS) return;
  store([...entries.filter((entry) => entry !== same), { at: now, message, count: (same?.count ?? 0) + 1, cleaned: false }]);
  onRecorded();
}

function store(entries: LoggedError[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)));
  } catch (reason) {
    console.warn("Das Fehlerprotokoll konnte nicht gespeichert werden.", reason);
  }
}

export function cleanErrors(redact: (text: string) => string, before = Date.now()) {
  const merged = new Map<string, LoggedError>();
  for (const entry of recentErrors()) {
    const next = entry.cleaned || entry.at > before ? entry : { ...entry, message: redact(before - entry.at < SAME_PROJECT_MS ? entry.message : withoutQuotes(entry.message)), cleaned: true };
    const known = merged.get(next.message);
    merged.delete(next.message);
    merged.set(next.message, { ...next, count: next.count + (known?.count ?? 0) });
  }
  store([...merged.values()]);
}

export function installErrorLog(recorded: () => void = () => {}, target: Window = window) {
  onRecorded = recorded;
  const onError = (event: ErrorEvent) => recordError(event.error ?? event.message);
  const onRejection = (event: PromiseRejectionEvent) => recordError(event.reason);
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
    onRecorded = () => {};
  };
}
