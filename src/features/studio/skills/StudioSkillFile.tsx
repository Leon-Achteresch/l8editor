import { lineDiff } from "./lib/line-diff";
import type { StudioSkillFileProps } from "./types/studio-skill-props";

const SIGNS = { same: " ", added: "+", removed: "−", gap: "⋯" };
const KINDS = { new: "neu", changed: "geändert", removed: "entfällt" };

export function StudioSkillFile({ change, marked }: StudioSkillFileProps) {
  const { path, kind, before, after } = change;
  return <section aria-label={path}>
    <h3><span>{path}</span>{marked && <small>{KINDS[kind]}</small>}</h3>
    {kind === "changed" ? <pre className="studio-skill-diff">{lineDiff(before ?? "", after ?? "").map((line, index) => <span key={index} data-kind={line.kind}><i aria-hidden="true">{SIGNS[line.kind]}</i>{line.text}{"\n"}</span>)}</pre> : <pre>{after ?? before}</pre>}
  </section>;
}
