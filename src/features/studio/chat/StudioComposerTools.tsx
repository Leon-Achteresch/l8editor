import { ArrowUp, BookOpenText, Clapperboard, ListChecks, ListPlus, Palette, Paperclip, Square } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { useStudioChat } from "./hooks/use-studio-chat";
import { activeThread } from "../lib/studio-active";
import { projectIsBusy } from "../lib/studio-queue";
import { runOf } from "../lib/studio-runs";
import { useStudioSkills } from "../skills/lib/skills-store";
import { VoiceButton } from "../voice/VoiceButton";
import { StudioApprovalSelect } from "./StudioApprovalSelect";
import { StudioHint } from "./StudioHint";
import { StudioModelPicker } from "./StudioModelPicker";
import type { StudioComposerToolsProps } from "./types/studio-composer";

const PLAN_HINT = "Die KI schreibt erst einen Plan und ändert noch nichts am Video.";

export function StudioComposerTools({ provider, reference, sendable, onFiles, onManageStyles }: StudioComposerToolsProps) {
  const plan = useStudioChat((state) => state.draft.plan);
  const run = useStudioChat((state) => runOf(state, state.activeThreadId));
  const answering = run !== null;
  const queues = useStudioChat((state) => answering || projectIsBusy(state, activeThread(state)?.project ?? state.newThreadProject));
  const change = useStudioChat((state) => state.changeDraft);
  const stop = useStudioChat((state) => state.stop);
  return <div className="studio-composer-tools">
    <IconButton icon={<Paperclip size={15} />} title="Dateien anhängen" tooltip="Clips, Bilder und Musik" tooltipSide="top" size="icon-sm" onClick={onFiles} />
    <IconButton icon={<Clapperboard size={15} />} title="Stilvorlage anhängen" tooltip="Video oder Bild, dessen Stil die KI übernimmt" tooltipSide="top" size="icon-sm" disabled={reference.reading !== null} onClick={() => void reference.choose()} />
    <IconButton icon={<Palette size={15} />} title="Stile" tooltip="Gespeicherte Looks benutzen und verwalten" tooltipSide="top" size="icon-sm" onClick={onManageStyles} />
    <IconButton icon={<BookOpenText size={15} />} title="Skills" tooltip="Anleitungen, die die KI mitliest" tooltipSide="top" size="icon-sm" term="skill" onClick={() => useStudioSkills.getState().setOpen(true)} />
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
