import { ArrowUp, Clapperboard, ListChecks, ListPlus, Palette, Paperclip, Square } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { useStudioStore } from "../lib/studio-store";
import { VoiceButton } from "../voice/VoiceButton";
import { StudioApprovalSelect } from "./StudioApprovalSelect";
import { StudioHint } from "./StudioHint";
import { StudioModelPicker } from "./StudioModelPicker";
import type { StudioComposerToolsProps } from "./types/studio-composer";

const PLAN_HINT = "Die KI schreibt erst einen Plan und ändert noch nichts am Video.";

export function StudioComposerTools({ provider, reference, sendable, onFiles, onManageStyles }: StudioComposerToolsProps) {
  const plan = useStudioStore((state) => state.draft.plan);
  const run = useStudioStore((state) => state.run);
  const answering = useStudioStore((state) => state.run !== null && state.run.thread === state.activeThreadId);
  const change = useStudioStore((state) => state.changeDraft);
  const stop = useStudioStore((state) => state.stop);
  const queues = run !== null;
  return <div className="studio-composer-tools">
    <IconButton icon={<Paperclip size={15} />} title="Dateien anhängen" tooltip="Clips, Bilder und Musik" tooltipSide="top" size="icon-sm" onClick={onFiles} />
    <IconButton icon={<Clapperboard size={15} />} title="Stilvorlage anhängen" tooltip="Video oder Bild, dessen Stil die KI übernimmt" tooltipSide="top" size="icon-sm" disabled={reference.reading !== null} onClick={() => void reference.choose()} />
    <IconButton icon={<Palette size={15} />} title="Stile" tooltip="Gespeicherte Looks benutzen und verwalten" tooltipSide="top" size="icon-sm" onClick={onManageStyles} />
    <StudioModelPicker provider={provider} />
    <div className="studio-composer-modes">
      <StudioApprovalSelect />
      <StudioHint text={PLAN_HINT}><Button variant="ghost" size="sm" className="studio-plan" aria-label="Erst planen" aria-description={PLAN_HINT} aria-pressed={plan} onClick={() => change({ plan: !plan })}><ListChecks aria-hidden="true" /><span>Erst planen</span></Button></StudioHint>
    </div>
    <div className="studio-composer-send">
      <VoiceButton />
      {answering && <IconButton variant={sendable ? "outline" : "default"} icon={<Square size={12} fill="currentColor" />} title="Stoppen" tooltip="Escape" tooltipSide="top" disabled={run?.stopping || run?.phase === "saving"} onClick={() => stop()} />}
      {(sendable || !answering) && <IconButton type="submit" variant="default" icon={queues ? <ListPlus size={15} /> : <ArrowUp size={15} />} title={queues ? "In die Warteschlange" : "Senden"} tooltip="Enter · Umschalt + Enter für neue Zeile" tooltipSide="top" disabled={!sendable} />}
    </div>
  </div>;
}
