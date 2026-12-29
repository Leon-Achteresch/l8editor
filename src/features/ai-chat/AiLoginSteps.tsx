import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { toast } from "@/lib/toast";
import type { AiLoginStepsProps } from "./types/ai-login-steps";

const COPIED_MS = 1_600;
const OPEN_TERMINAL = navigator.userAgent.includes("Windows")
  ? "Drück die Windows-Taste, tipp „Terminal“ und drück Enter. Ein Fenster für Texteingaben geht auf."
  : "Öffne das Programm „Terminal“. Ein Fenster für Texteingaben geht auf.";

export function AiLoginSteps({ command }: AiLoginStepsProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => navigator.clipboard.writeText(command).then(() => setCopied(true), () => toast.error("Kopieren ging nicht. Tipp den Befehl ab."));
  return <>
    <p>Du bist noch nicht angemeldet. Das machst du einmal außerhalb von l8editor:</p>
    <ol className="ai-login-steps">
      <li>{OPEN_TERMINAL}</li>
      <li>Kopier diesen Befehl, füg ihn dort ein und drück Enter:
        <span className="ai-login-command"><code>{command}</code><IconButton size="icon-sm" icon={copied ? <Check size={14} /> : <Copy size={14} />} title={copied ? "Kopiert" : "Befehl kopieren"} tooltip="Befehl in die Zwischenablage kopieren" onClick={() => void copy()} /></span>
      </li>
      <li>Dein Browser geht auf. Melde dich dort an, dann klick hier auf „Erneut prüfen“.</li>
    </ol>
  </>;
}
