import { ArrowRight, FolderOpen, Play, Plus } from "lucide-react";
import { m } from "motion/react";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { CompositionWelcomeArtwork } from "./CompositionWelcomeArtwork";
import type { CompositionWelcomeProps } from "./types/composition-welcome";
import "./composition-welcome.css";

export function CompositionWelcome({ busy, hasProject, onCreate, onNewProject, onBrowse, onDemo }: CompositionWelcomeProps) {
  const { reveal, reducedMotion } = useMotionFeedback();
  return <m.section {...reveal} className="composition-welcome" aria-labelledby="composition-welcome-title" aria-busy={busy}>
    <div className="welcome-layout">
      <m.div {...reveal} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="welcome-visual"><CompositionWelcomeArtwork busy={busy} /></m.div>
      <m.div {...reveal} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="welcome-content">
        <h1 id="composition-welcome-title">Gib deiner Idee <span>Bewegung.</span></h1>
      </m.div>
      <div className="welcome-launch">
        <div className="welcome-actions">
          <Button size="lg" onClick={hasProject ? onBrowse : onNewProject} disabled={busy}><Plus aria-hidden="true" />{hasProject ? "Projekt fortsetzen" : "Neues Projekt"}</Button>
          <Button size="lg" variant="ghost" onClick={onBrowse} disabled={busy}><FolderOpen aria-hidden="true" />Projekte öffnen</Button>
        </div>
        {hasProject && <Button variant="ghost" onClick={onCreate} disabled={busy}><Plus aria-hidden="true" />Komposition im Projekt ergänzen</Button>}
        <div className="welcome-demo"><Button variant="ghost" size="sm" onClick={onDemo} disabled={busy}><Play aria-hidden="true" />Demo entdecken<ArrowRight aria-hidden="true" /></Button></div>
      </div>
    </div>
  </m.section>;
}
