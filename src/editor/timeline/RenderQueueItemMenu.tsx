import { useDensity } from "@/hooks/use-density";
import { ListPlus, MoreHorizontal, Pause, RotateCcw, Trash2 } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { RenderQueueItemMenuProps } from "./types/render-queue-item-menu";

export function RenderQueueItemMenu({ name, disabled, status, onSetQueued, onRetry, onRemove }: RenderQueueItemMenuProps) {
  const density = useDensity();
  const retryable = status === "Failed" || status === "UserStopped" || status === "Done";
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><IconButton size="icon-xs" title={`Renderauftrag ${name}`} tooltip="Renderauftrag" icon={<MoreHorizontal size={14} />} disabled={disabled} /></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-44" data-density={density}>
      {status === "Queued" && <DropdownMenuItem onSelect={() => onSetQueued(false)}><Pause />Pausieren</DropdownMenuItem>}
      {status === "Unqueued" && <DropdownMenuItem onSelect={() => onSetQueued(true)}><ListPlus />Wieder einplanen</DropdownMenuItem>}
      {retryable && <DropdownMenuItem onSelect={onRetry}><RotateCcw />Erneut rendern</DropdownMenuItem>}
      <DropdownMenuItem variant="destructive" onSelect={onRemove}><Trash2 />Entfernen</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
