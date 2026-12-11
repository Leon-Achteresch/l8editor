import type { McpAuditEntry } from "../types/mcp-audit";

export function auditKeys(entries: readonly McpAuditEntry[]): string[] {
  const seen = new Map<string, number>();
  return entries.map(({ time, tool }) => {
    const base = `${time}-${tool}`;
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return `${base}-${occurrence}`;
  });
}
