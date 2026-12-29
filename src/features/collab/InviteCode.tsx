import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { renewCode } from "./lib/collab-api";
import type { InviteCodeProps } from "./types/view";

const COPIED_MS = 1_600;

export function InviteCode({ code, seconds, onAction }: InviteCodeProps) {
  const [copied, setCopied] = useState(false);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!code || seconds === null) return;
    setExpired(false);
    const timer = setTimeout(() => setExpired(true), seconds * 1_000);
    return () => clearTimeout(timer);
  }, [code, seconds]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  if (!code || expired) return <div className="invite-code" data-expired="true">
    <span className="studio-note">Der Code gilt nicht mehr.</span>
    <Button size="sm" variant="outline" onClick={() => onAction(renewCode)}>Neuer Code</Button>
  </div>;
  return <div className="invite-code">
    <code>{code}</code>
    <IconButton size="icon-sm" icon={copied ? <Check size={14} /> : <Copy size={14} />} title={copied ? "Kopiert" : "Code kopieren"} tooltip="Einladungscode in die Zwischenablage kopieren"
      onClick={() => onAction(async () => { await navigator.clipboard.writeText(code); setCopied(true); })} />
    <span className="studio-note">Gilt 10 Minuten. Gib ihn nur Personen, die mitarbeiten sollen.</span>
  </div>;
}
