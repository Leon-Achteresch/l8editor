const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

export function shortAge(then: number, now: number) {
  const age = Math.max(0, now - then);
  if (age < MINUTE) return "jetzt";
  if (age < HOUR) return `${Math.floor(age / MINUTE)} Min.`;
  if (age < DAY) return `${Math.floor(age / HOUR)} Std.`;
  if (age < WEEK) return `${Math.floor(age / DAY)} Tg.`;
  const date = new Date(then);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", ...(sameYear ? {} : { year: "2-digit" }) });
}

export function fullTime(then: number) {
  return new Date(then).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
}
