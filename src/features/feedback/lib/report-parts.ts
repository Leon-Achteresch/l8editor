import { withoutQuotes } from "@/lib/redact-secrets";
import type { LoggedError } from "@/features/errors/types/error-log";
import type { FeedbackFacts } from "../types/feedback-facts";
import type { ReportPart, ReportPartId } from "../types/feedback-draft";

export const PART_LABELS: Record<ReportPartId, string> = {
  app: "App-Version",
  system: "Betriebssystem",
  project: "Projektgröße",
  errors: "Fehlermeldungen",
  crash: "Interner Fehler",
};

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });
const time = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

function projectText({ project }: FeedbackFacts) {
  if (!project) return "";
  const layers = project.layers === 1 ? "1 Ebene" : `${project.layers} Ebenen`;
  return `${project.width} × ${project.height}, ${number.format(project.frameRate)} FPS, ${layers}, ${number.format(project.seconds)} s`;
}

function errorText(shown: string | null, logged: LoggedError[], clean: (text: string) => string, redact: (text: string) => string) {
  const current = shown ? clean(shown).trim() : "";
  const messages = [current];
  const lines: string[] = [];
  for (const entry of [...logged].reverse()) {
    const message = redact(entry.cleaned ? entry.message : withoutQuotes(entry.message)).trim();
    if (messages.some((known) => known.includes(message) || (known && message.includes(known)))) continue;
    messages.push(message);
    lines.push(`${time.format(entry.at)}${entry.count > 1 ? ` (${entry.count}×)` : ""} ${message}`);
  }
  return [current, ...lines].filter(Boolean).join("\n\n");
}

export function reportParts(facts: FeedbackFacts | null, error: string | null, logged: LoggedError[], redact: (text: string) => string): ReportPart[] {
  const clean = facts?.projectChecked ? redact : (text: string) => redact(withoutQuotes(text));
  const parts: [ReportPartId, string][] = [
    ["app", facts ? [`l8editor ${facts.version}`, facts.webview && `WebView ${facts.webview}`].filter(Boolean).join(", ") : ""],
    ["system", facts?.system ?? ""],
    ["project", facts ? projectText(facts) : ""],
    ["errors", errorText(error, logged, clean, redact)],
    ["crash", facts?.crash ? redact(withoutQuotes(facts.crash)) : ""],
  ];
  return parts.filter(([, text]) => text).map(([id, text]) => ({ id, text, included: true }));
}
