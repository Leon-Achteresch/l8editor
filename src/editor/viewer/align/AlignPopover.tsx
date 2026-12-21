import { AlignHorizontalSpaceAround } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLayerAlign } from "./hooks/use-layer-align";
import { ALIGN_ACTIONS, ALIGN_TARGETS, DISTRIBUTE_ACTIONS } from "./lib/layer-align";
import type { AlignPopoverProps } from "./types/layer-align";
import "./align-popover.css";

export function AlignPopover(props: AlignPopoverProps) {
  const { target, setTarget, disabled, alignDisabled, distributeDisabled, align, distribute } = useLayerAlign(props);
  return <Popover>
    <PopoverTrigger asChild><IconButton icon={<AlignHorizontalSpaceAround size={14} />} title="Ausrichten" tooltip="Ausgewählte Ebenen ausrichten oder verteilen" disabled={disabled} /></PopoverTrigger>
    <PopoverContent align="end" collisionPadding={12} aria-label="Ausrichten und verteilen" className="align-popover">
      <StudioSelect aria-label="Ausrichten an" options={ALIGN_TARGETS} value={target}
        onValueChange={(next) => { const found = ALIGN_TARGETS.find((option) => option.value === next); if (found) setTarget(found.value); }} />
      <div className="align-popover-row" role="group" aria-label="Ausrichten">
        {ALIGN_ACTIONS.map((action) => <IconButton key={action.edge} icon={action.icon} title={action.title} tooltip={action.title} size="icon-sm" disabled={alignDisabled} onClick={() => { void align(action.edge); }} />)}
      </div>
      <div className="align-popover-row" role="group" aria-label="Verteilen">
        {DISTRIBUTE_ACTIONS.map((action) => <IconButton key={action.edge} icon={action.icon} title={action.title} tooltip={distributeDisabled ? "Ab drei Ebenen" : action.title} size="icon-sm" disabled={distributeDisabled} onClick={() => { void distribute(action.edge); }} />)}
      </div>
    </PopoverContent>
  </Popover>;
}
