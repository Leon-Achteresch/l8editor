import { CloudOff, RefreshCw } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import type { AccountConnectionControlProps } from "./types/account-connection-control";
import "./account-connection-control.css";

export function AccountConnectionControl({ status, children }: AccountConnectionControlProps) {
  const message = status === "reconnecting" ? "Verbindung wird wiederhergestellt …" : status === "disconnected" ? "Backend-Verbindung unterbrochen." : "Konto";
  const Icon = status === "disconnected" ? CloudOff : RefreshCw;
  return <SharedTooltipProvider><Tooltip>
    <TooltipTrigger asChild><div className="account-connection-control" data-status={status}>
      {children}
      {status !== "ready" && <><Icon className="account-connection-indicator" size={14} aria-hidden="true" /><span className="sr-only" role="status" aria-label="Kontoverbindung">{message}</span></>}
    </div></TooltipTrigger>
    <TooltipContent side="right" sideOffset={8} className="studio-tooltip"><strong>{message}</strong>{status !== "ready" && <p>Lokales Bearbeiten bleibt möglich.</p>}</TooltipContent>
  </Tooltip></SharedTooltipProvider>;
}
