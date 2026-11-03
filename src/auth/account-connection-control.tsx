import { CloudOff, RefreshCw } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import type { AccountConnectionControlProps } from "./types/account-connection-control";
import "./account-connection-control.css";

export function AccountConnectionControl({ status, children }: AccountConnectionControlProps) {
  const message = status === "reconnecting" ? "Reconnecting…" : status === "disconnected" ? "Backend connection lost." : "Account";
  const Icon = status === "disconnected" ? CloudOff : RefreshCw;
  return <SharedTooltipProvider><Tooltip>
    <TooltipTrigger asChild><div className="account-connection-control" data-status={status}>
      {children}
      {status !== "ready" && <><Icon className="account-connection-indicator" size={14} aria-hidden="true" /><span className="sr-only" role="status" aria-label="Account connection">{message}</span></>}
    </div></TooltipTrigger>
    <TooltipContent side="right" sideOffset={8} className="studio-tooltip"><strong>{message}</strong>{status !== "ready" && <p>Local editing remains available.</p>}</TooltipContent>
  </Tooltip></SharedTooltipProvider>;
}
