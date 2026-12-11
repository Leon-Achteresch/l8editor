import { Check } from "lucide-react";
import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { SettingsRow } from "@/features/preferences/settings-row";
import type { McpClientRowProps } from "./types/mcp-client-row";

export function McpClientRow({ client, busy, error, onToggle }: McpClientRowProps) {
  const { reveal } = useMotionFeedback();
  const state = client.registered ? "Eingetragen" : client.installed ? null : "Nicht gefunden";
  return <SettingsRow title={client.name} description={<span className="mcp-path" title={client.configPath}>{client.configPath}</span>}
    control={<div className="mcp-client-control">
      {state && <m.span key={state} {...reveal} className="settings-feature-state" data-registered={client.registered}>
        {client.registered && <Check size={13} aria-hidden="true" />}{state}
      </m.span>}
      <Button variant={client.registered ? "ghost" : "secondary"} size="sm" disabled={busy} onClick={onToggle}
        aria-label={`${client.registered ? "Entfernen aus" : "Eintragen in"} ${client.name}`}>
        {client.registered ? "Entfernen" : "Eintragen"}
      </Button>
    </div>}>
    {error && <p role="alert">{error}</p>}
  </SettingsRow>;
}
