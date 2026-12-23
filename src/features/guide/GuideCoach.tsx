import { ArrowLeft, MessageCircleQuestion } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { IconButton } from "@/components/interaction/IconButton";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/error-message";
import { GuideCardFrame } from "./GuideCardFrame";
import { useStepHint } from "./hooks/use-step-hint";
import { isAlreadyAnimated } from "./lib/guide-goals";
import { isElsewhere } from "./lib/guide-run";
import { useGuideStore } from "./lib/guide-store";
import { isLayerGone } from "./lib/guide-values";
import { scrollThere } from "./lib/guide-dom";
import { hopText } from "./lib/hop-text";
import { canPerform, performStep } from "./lib/perform-step";
import type { GuideCoachProps } from "./types/guide-view";

const DRAFT = "Drück Enter, damit der Wert übernommen wird.";
const UNDONE = "Dieser Schritt wurde rückgängig gemacht. Hier geht es weiter.";

export function GuideCoach({ run, world, hop, target }: GuideCoachProps) {
  const { back, skip, stop, help, askForHelp } = useGuideStore();
  const [working, setWorking] = useState(false);
  const step = run.guide.steps[run.index];
  const detour = hopText(hop, run, world);
  const stuck = useStepHint(run, world, detour === null);
  const hint = hop?.draft && step.done.kind !== "text" ? DRAFT : stuck;
  const performable = canPerform(step.done) && !run.review && hop?.reason !== "scroll"
    && !isElsewhere(run, world) && !isLayerGone(run, world) && !isAlreadyAnimated(step.done, world, run);
  const perform = async () => {
    setWorking(true);
    help(true);
    try { await performStep(run, world); }
    catch (reason) {
      help(false);
      toast.error(errorMessage(reason, "Der Schritt ließ sich nicht ausführen."));
    } finally { setWorking(false); }
  };
  return <GuideCardFrame title={`Führung: ${run.guide.title}`} heading={`Schritt ${run.index + 1} von ${run.guide.steps.length}`} target={target} closeTitle="Führung beenden" onClose={stop}>
    <progress className="guide-card-progress" aria-hidden="true" max={run.guide.steps.length} value={run.index} />
    <div className="guide-card-text" aria-live="polite" aria-atomic="true">
      {run.notice === "undone" && <small>{UNDONE}</small>}
      {detour ? <><p>{detour}</p><small>{step.text}</small></> : <p>{step.text}</p>}
      {hint && <p className="guide-card-hint">{hint}</p>}
    </div>
    <footer className="guide-card-actions">
      <IconButton icon={<ArrowLeft />} title="Zurück" tooltip="Vorigen Schritt noch einmal zeigen" disabled={run.index === 0} onClick={back} />
      <Button size="sm" variant="ghost" onClick={skip}>{run.review ? "Weiter" : "Überspringen"}</Button>
      <span className="guide-card-spacer" />
      {askForHelp && hint && <IconButton icon={<MessageCircleQuestion />} title="KI fragen" tooltip="Im Chat nach Hilfe für diesen Schritt fragen" onClick={() => askForHelp(`Ich komme bei diesem Schritt nicht weiter: ${step.text}`)} />}
      {hop?.reason === "scroll" && <Button size="sm" variant="secondary" onClick={() => scrollThere(hop)}>Hinscrollen</Button>}
      {performable && <Button size="sm" variant="secondary" disabled={working} onClick={() => void perform()}>Mach du das</Button>}
    </footer>
  </GuideCardFrame>;
}
