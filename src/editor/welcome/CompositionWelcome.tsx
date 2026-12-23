import { FolderOpen, Play, Plus, Puzzle, Sprout } from "lucide-react";
import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { EDITOR_COMMAND_LABELS } from "../lib/editor-command-labels";
import { WelcomeInvite } from "./WelcomeInvite";
import { useFirstVisit } from "./hooks/use-first-visit";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { Illustration } from "@/components/illustration/Illustration";
import { FIRST_STEPS_COMMAND } from "@/features/guide/lib/first-steps";
import type { CompositionWelcomeProps } from "./types/composition-welcome";
import "./composition-welcome.css";

export function CompositionWelcome({ busy, hasProject, onCreate, onNewProject, onBrowse, onDemo, onFirstSteps, onAddons }: CompositionWelcomeProps) {
  const { reveal, reducedMotion } = useMotionFeedback();
  const { invited, dismiss } = useFirstVisit();
  const firstSteps = () => { dismiss(); onFirstSteps(); };
  return <m.section {...reveal} className="composition-welcome" aria-labelledby="composition-welcome-title" aria-busy={busy}>
    <div className="welcome-layout">
      <m.div {...reveal} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="welcome-visual"><Illustration name="welcome" size={240} /></m.div>
      <m.div {...reveal} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="welcome-content">
        <h1 id="composition-welcome-title">Gib deiner Idee <span>Bewegung.</span></h1>
      </m.div>
      <div className="welcome-launch">
        <div className="welcome-actions">
          <Button size="lg" {...guideAnchor("welcome.new")} onClick={hasProject ? onBrowse : onNewProject} disabled={busy}><Plus aria-hidden="true" />{hasProject ? "Projekt fortsetzen" : "Neues Projekt"}</Button>
          <Button size="lg" variant="ghost" onClick={onBrowse} disabled={busy}><FolderOpen aria-hidden="true" />Projekte öffnen</Button>
        </div>
        {hasProject && <Button variant="ghost" onClick={onCreate} disabled={busy}><Plus aria-hidden="true" />Komposition im Projekt ergänzen</Button>}
        {invited && <WelcomeInvite busy={busy} onStart={firstSteps} onDismiss={dismiss} />}
        <div className="welcome-demo">
          {!invited && <Button variant="ghost" size="sm" onClick={firstSteps} disabled={busy}><Sprout aria-hidden="true" />{EDITOR_COMMAND_LABELS[FIRST_STEPS_COMMAND]}</Button>}
          <Button variant="ghost" size="sm" onClick={onDemo} disabled={busy}><Play aria-hidden="true" />Demo entdecken</Button>
          <Button variant="ghost" size="sm" onClick={onAddons} disabled={busy}><Puzzle aria-hidden="true" />Mit Add-on starten</Button>
        </div>
      </div>
    </div>
  </m.section>;
}
