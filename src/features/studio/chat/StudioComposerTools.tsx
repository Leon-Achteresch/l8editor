import { ArrowUp, Clapperboard, Hand, ListChecks, ListPlus, Palette, Paperclip, Square, Zap } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { useStudioStore } from "../lib/studio-store";
import { StudioModelPicker } from "./StudioModelPicker";
import type { StudioComposerToolsProps } from "./types/studio-composer";

const APPROVALS = [
  { value: "ask", label: <span className="studio-approval-mode"><Hand size={13} aria-hidden="true" /><span>Nachfragen</span></span> },
  { value: "auto", label: <span className="studio-approval-mode"><Zap size={13} aria-hidden="true" /><span>Selbstständig</span></span> },
];

export function StudioComposerTools({ provider, reference, sendable, onFiles, onManageStyles }: StudioComposerToolsProps) {
  const plan = useStudioStore((state) => state.draft.plan);
  const approval = useStudioStore((state) => state.settings.approval);
  const run = useStudioStore((state) => state.run);
  const answering = useStudioStore((state) => state.run !== null && state.run.thread === state.activeThreadId);
  const change = useStudioStore((state) => state.changeDraft);
  const changeSettings = useStudioStore((state) => state.changeSettings);
  const stop = useStudioStore((state) => state.stop);
  const queues = run !== null;
  return <div className="studio-composer-tools">
    <IconButton icon={<Paperclip size={15} />} title="Dateien anhängen" tooltip="Clips, Bilder und Musik" tooltipSide="top" size="icon-sm" onClick={onFiles} />
    <IconButton icon={<Clapperboard size={15} />} title="Stilvorlage anhängen" tooltip="Video oder Bild, dessen Stil die KI übernimmt" tooltipSide="top" size="icon-sm" disabled={reference.reading !== null} onClick={() => void reference.choose()} />
    <IconButton icon={<Palette size={15} />} title="Stile" tooltip="Gespeicherte Looks benutzen und verwalten" tooltipSide="top" size="icon-sm" onClick={onManageStyles} />
    <StudioModelPicker provider={provider} />
    <div className="studio-composer-modes">
      <StudioSelect aria-label="Freigabe" options={APPROVALS} value={approval} onValueChange={(value) => changeSettings({ approval: value === "auto" ? "auto" : "ask" })} />
      <Button variant="ghost" size="sm" className="studio-plan" aria-label="Erst planen" aria-pressed={plan} onClick={() => change({ plan: !plan })}><ListChecks aria-hidden="true" /><span>Erst planen</span></Button>
    </div>
    <div className="studio-composer-send">
      {answering && <IconButton variant={sendable ? "outline" : "default"} icon={<Square size={12} fill="currentColor" />} title="Stoppen" tooltip="Escape" tooltipSide="top" disabled={run?.stopping || run?.phase === "saving"} onClick={() => stop()} />}
      {(sendable || !answering) && <IconButton type="submit" variant="default" icon={queues ? <ListPlus size={15} /> : <ArrowUp size={15} />} title={queues ? "In die Warteschlange" : "Senden"} tooltip="Enter · Umschalt + Enter für neue Zeile" tooltipSide="top" disabled={!sendable} />}
    </div>
  </div>;
}
