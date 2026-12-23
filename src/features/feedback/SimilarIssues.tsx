import { ArrowUpRight } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { errorMessage } from "@/lib/error-message";
import { useSimilarIssues } from "./hooks/use-similar-issues";
import { openIssue } from "./lib/issue-link";
import type { SimilarIssuesProps } from "./types/feedback-form";

export function SimilarIssues({ draft }: SimilarIssuesProps) {
  const { reveal } = useMotionFeedback();
  const { similar, failed } = useSimilarIssues(draft);
  const open = (url: string) => { openIssue(url).catch((reason: unknown) => toast.error(errorMessage(reason, "Der Browser ließ sich nicht öffnen."))); };
  if (failed) return <p className="feedback-hint">Ähnliche Meldungen ließen sich nicht prüfen.</p>;
  return <AnimatePresence initial={false}>
    {similar.length > 0 && <m.section {...reveal} className="feedback-similar" aria-label="Ähnliche Meldungen" aria-live="polite">
      <h4>Schon gemeldet?</h4>
      <ul>{similar.map((issue) => <li key={issue.number}>
        <Button variant="ghost" size="sm" onClick={() => open(issue.url)}><span>{issue.title}</span><ArrowUpRight aria-hidden="true" /></Button>
      </li>)}</ul>
    </m.section>}
  </AnimatePresence>;
}
