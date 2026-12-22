import { Button } from "@/components/ui/button";
import { GlossaryDemo } from "./GlossaryDemo";
import { GLOSSARY, isGlossaryId } from "./lib/glossary";
import type { GlossaryDetailProps } from "./types/glossary";
import "./glossary.css";

export function GlossaryDetail({ id, onOpen }: GlossaryDetailProps) {
  const { term, english, text, canva, related } = GLOSSARY[id];
  return <section className="glossary-detail" aria-label="Erklärung" aria-live="polite">
    <h2>{term}{english !== term && <span lang="en">{english}</span>}</h2>
    <GlossaryDemo key={id} id={id} />
    <p>{text}</p>
    {canva && <p className="glossary-canva">{canva}</p>}
    <div className="glossary-related" role="group" aria-label="Verwandte Begriffe">
      {related.filter(isGlossaryId).map((other) => <Button key={other} type="button" variant="secondary" size="xs" onClick={() => onOpen(other)}>{GLOSSARY[other].term}</Button>)}
    </div>
  </section>;
}
