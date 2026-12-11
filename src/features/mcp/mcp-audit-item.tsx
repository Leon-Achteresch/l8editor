import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { McpAuditItemProps } from "./types/mcp-audit-item";

const OUTCOME_LABELS = {
  ok: "Ausgeführt", failed: "Fehler", declined: "Abgelehnt", read_only: "Nur lesen", unavailable: "Nicht verfügbar",
} as const;
const TIER_LABELS = { read: "Lesen", edit: "Bearbeiten", confirm: "Rückfrage" } as const;
const TIME_FORMAT = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function McpAuditItem({ entry }: McpAuditItemProps) {
  const { reveal } = useMotionFeedback();
  const date = new Date(entry.time);
  return <m.li {...reveal} className="mcp-audit-item">
    <time dateTime={date.toISOString()}>{TIME_FORMAT.format(date)}</time>
    <span className="mcp-audit-tool">{entry.tool}</span>
    <span className="mcp-audit-tier">{entry.tier ? TIER_LABELS[entry.tier] : "–"}</span>
    <span className="mcp-audit-outcome" data-outcome={entry.outcome}>{OUTCOME_LABELS[entry.outcome]}</span>
  </m.li>;
}
