import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { SettingsRow } from "@/features/preferences/settings-row";
import type { McpCommandRowProps } from "./types/mcp-command-row";

const COPIED_MS = 2000;

export function McpCommandRow({ command }: McpCommandRowProps) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setFailed(false);
      setCopied(true);
    } catch {
      setFailed(true);
    }
  };
  return <SettingsRow title="Andere Clients" description={<code className="mcp-command" title={command}>{command}</code>}
    control={<IconButton title={copied ? "Kopiert" : "Befehl kopieren"} tooltip="Befehl kopieren" size="icon-sm"
      icon={copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} onClick={() => void copy()} />}>
    {failed && <p role="alert">Kopieren fehlgeschlagen.</p>}
  </SettingsRow>;
}
