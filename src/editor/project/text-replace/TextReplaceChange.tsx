import { TextReplaceMarkedText } from "./TextReplaceMarkedText";
import { charRange, insertedRanges, plural, styleLabel, targetName } from "./lib/text-replace-view";
import type { TextReplaceChangeProps } from "./types/text-replace";

export function TextReplaceChange({ change,target,matches,replacement }: TextReplaceChangeProps) {
  const unchanged=change.before.text===change.after.text;
  return <article className="text-replace-change" aria-label={targetName(target)}>
    <header className="text-replace-layer-title">
      <span className="text-replace-name">{target.layerName}</span><span className="text-replace-id">#{target.layer}</span>
      <span className="text-replace-layer-count">{unchanged ? "unverändert" : plural(change.matches,"Ersetzung","Ersetzungen")}</span>
    </header>
    <ul className="text-replace-ranges" aria-label="Gewählte Bereiche">{matches.map(match=>{
      const hit=target.hits.find(item=>item.start===match.start && item.end===match.end);
      return <li key={match.start}>Zeichen {charRange(match)}<span>{styleLabel(hit?.style ?? null)}</span></li>;
    })}</ul>
    <div className="text-replace-diff">
      <div><span className="text-replace-diff-label">Vorher</span><TextReplaceMarkedText text={change.before.text} ranges={matches} kind="removed" /></div>
      <div><span className="text-replace-diff-label">Nachher</span><TextReplaceMarkedText text={change.after.text} ranges={insertedRanges(matches,replacement)} kind="inserted" /></div>
    </div>
  </article>;
}
