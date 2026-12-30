import { formatBytes } from "@/features/settings/lib/format-bytes";
import { lineDiff } from "./lib/line-diff";
import type { StudioSkillFileProps } from "./types/studio-skill-props";

const SIGNS = { same: " ", added: "+", removed: "−", gap: "⋯" };

export function StudioSkillFile({ file }: StudioSkillFileProps) {
  const { path, bytes, text, before } = file;
  return <section aria-label={path}>
    <h3><span>{path}</span><small>{formatBytes(bytes)}</small></h3>
    {before === null ? <pre>{text}</pre> : <pre className="studio-skill-diff">{lineDiff(before, text).map((line, index) => <span key={index} data-kind={line.kind}><i aria-hidden="true">{SIGNS[line.kind]}</i>{line.text}{"\n"}</span>)}</pre>}
  </section>;
}
