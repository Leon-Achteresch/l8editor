import { GLOSSARY_DEMOS } from "./lib/glossary-demos";
import type { GlossaryDemoProps } from "./types/glossary";
import "./glossary-demo.css";

export function GlossaryDemo({ id }: GlossaryDemoProps) {
  if (!GLOSSARY_DEMOS.has(id)) return null;
  return <span className="glossary-demo" data-demo={id} aria-hidden="true"><i /><i /><i /></span>;
}
