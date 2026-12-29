import { useUiStore } from "@/stores/ui-store";
import { GlossaryDemo } from "./GlossaryDemo";
import { GLOSSARY } from "./lib/glossary";
import type { GlossaryNoteProps } from "./types/glossary";
import "./glossary.css";

export function GlossaryNote({ id, heading = false }: GlossaryNoteProps) {
  const explainTerms = useUiStore((state) => state.explainTerms);
  if (!explainTerms) return null;
  const { term, english, text, canva } = GLOSSARY[id];
  return <span className="glossary-note" data-term={id} data-delayed={!heading || undefined}>
    {heading && <span className="glossary-heading"><strong>{term}</strong>{english !== term && <span lang="en">{english}</span>}</span>}
    <GlossaryDemo id={id} />
    <span>{text}</span>
    {canva && <span className="glossary-canva">{canva}</span>}
  </span>;
}
