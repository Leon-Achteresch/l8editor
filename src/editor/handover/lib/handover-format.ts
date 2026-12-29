import type { HandoverFont, HandoverNoteContent, HandoverStep } from "../types/handover";

const UNITS = ["B", "KB", "MB", "GB", "TB"];
const UNIT_BYTES = 1024;
const PERCENT = 100;

export function formatBytes(bytes: number) {
  const unit = bytes < 1 ? 0 : Math.min(Math.floor(Math.log(bytes) / Math.log(UNIT_BYTES)), UNITS.length - 1);
  const value = bytes / UNIT_BYTES ** unit;
  return `${value.toLocaleString("de-DE", { maximumFractionDigits: unit > 1 && value < PERCENT ? 1 : 0 })} ${UNITS[unit]}`;
}

export function formatCount(count: number, one: string, many: string) {
  return `${count.toLocaleString("de-DE")} ${count === 1 ? one : many}`;
}

export function handedOverBy(from: string, createdAt: number) {
  const date = createdAt > 0 ? new Date(createdAt * 1000).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : "";
  return [from && `von ${from}`, date && `am ${date}`].filter(Boolean).join(" ");
}

export function fontLabel({ family, reason }: HandoverFont) {
  return `${family} (${reason === "license" ? "Lizenz erlaubt keine Weitergabe" : "nicht installiert"})`;
}

export function stepPercent(step: HandoverStep | null) {
  if (!step) return 0;
  return step.total > 0 ? Math.min(PERCENT, Math.floor((step.done / step.total) * PERCENT)) : PERCENT;
}

export function hasNote(note: HandoverNoteContent) {
  return Boolean(note.status || note.open || note.contact);
}

export function handoverFileName(name: string, extension: string, now = new Date()) {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
  return `${name} ${day}.${extension}`;
}
