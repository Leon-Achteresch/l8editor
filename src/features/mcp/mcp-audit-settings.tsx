import { AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/features/preferences/settings-group";
import { SettingsRow } from "@/features/preferences/settings-row";
import { useMcpAudit } from "./hooks/use-mcp-audit";
import { McpAuditItem } from "./mcp-audit-item";
import { auditKeys } from "./lib/audit-keys";

export function McpAuditSettings() {
  const { entries, loadError, clearError, clearing, clear } = useMcpAudit();
  if (!entries && !loadError) return null;
  const count = entries?.length ?? 0;
  const status = loadError ? <span role="alert">{loadError}</span> : count === 1 ? "1 Aufruf" : count ? `${count} Aufrufe` : "Noch keine Aufrufe.";
  const keys = auditKeys(entries ?? []);
  return <SettingsGroup id="mcp-audit-title" title="Protokoll">
    <SettingsRow title="Aufrufe" description={status}
      control={<Button variant="secondary" size="sm" disabled={!count || clearing} onClick={clear}>Leeren</Button>}>
      {clearError && <p role="alert">{clearError}</p>}
      {entries && count > 0 && <ol className="mcp-audit-list" aria-label="MCP-Aufrufe">
        <AnimatePresence initial={false}>
          {entries.map((entry, index) => <McpAuditItem key={keys[index]} entry={entry} />)}
        </AnimatePresence>
      </ol>}
    </SettingsRow>
  </SettingsGroup>;
}
