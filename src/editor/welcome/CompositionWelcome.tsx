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
      <m.div {...reveal} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="welcome-content">
        <span className="welcome-eyebrow"><i />DEIN MOTION STUDIO</span>
        <h1 id="composition-welcome-title">Gib deiner Idee <span>Bewegung.</span></h1>
        <p>{hasProject ? "Dein Projekt wartet. Zeit für den nächsten guten Schnitt." : "Ein erster Frame. Und alles, was du daraus machst."}</p>
      </m.div>
      <m.div {...reveal} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="welcome-visual"><CompositionWelcomeArtwork busy={busy} /></m.div>
      <div className="welcome-launch">
        <div className="welcome-actions">
          <Button size="lg" onClick={hasProject ? onBrowse : onNewProject} disabled={busy}><Plus aria-hidden="true" />{hasProject ? "Projekt fortsetzen" : "Neues Projekt"}<ArrowRight aria-hidden="true" /></Button>
          <Button size="lg" variant="outline" onClick={onBrowse} disabled={busy}><FolderOpen aria-hidden="true" />Projekte öffnen</Button>
        </div>
        {hasProject && <Button variant="ghost" onClick={onCreate} disabled={busy}><Plus aria-hidden="true" />Komposition im Projekt ergänzen</Button>}
        <div className="welcome-demo"><span>Nur neugierig?</span><Button variant="ghost" size="sm" onClick={onDemo} disabled={busy}><Play aria-hidden="true" />Demo entdecken<ArrowRight aria-hidden="true" /></Button></div>
      </div>
    </div>
    <div className="welcome-footnote" aria-hidden="true"><span>VON DER ERSTEN IDEE BIS ZUM LETZTEN FRAME.</span><span>WENIGER GRENZEN. MEHR PLAY.</span></div>
  </m.section>;
}
