import { History } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HistoryEntry } from "./HistoryEntry";
import { useHistory } from "./hooks/use-history";
import type { HistoryPopoverProps } from "./types/history";
import "./history.css";

export function HistoryPopover(props: HistoryPopoverProps) {
  const { lists, failed, reload, jump } = useHistory(props);
  const current = lists?.steps.findIndex((state) => state.current) ?? -1;
  return <Popover open={props.open} onOpenChange={props.onOpenChange}>
    <PopoverTrigger asChild><IconButton icon={<History size={15} />} title="Verlauf" tooltip="Zu einem früheren Stand springen" disabled={props.disabled} /></PopoverTrigger>
    <PopoverContent align="end" collisionPadding={12} className="history-popover" aria-label="Verlauf">
      <strong>Verlauf</strong>
      {failed && <p role="alert" className="studio-error">Der Verlauf konnte nicht geladen werden. <Button variant="outline" size="sm" onClick={reload}>Erneut laden</Button></p>}
      {lists && <div className="history-scroll studio-scroll" tabIndex={-1}>
        <ol aria-label="Schritte, neueste zuerst">
          {lists.steps.map((state, index) => <HistoryEntry key={state.id} state={state} undone={index < current} disabled={props.busy} onSelect={jump} />)}
        </ol>
        {lists.others.length > 0 && <>
          <h3>Verworfene Schritte</h3>
          <ol aria-label="Verworfene Schritte">
            {lists.others.map((state) => <HistoryEntry key={state.id} state={state} undone disabled={props.busy} onSelect={jump} />)}
          </ol>
        </>}
      </div>}
    </PopoverContent>
  </Popover>;
}
