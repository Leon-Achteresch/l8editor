import { displayLineBreaks, markSegments } from "./lib/text-replace-view";
import type { TextReplaceMarkedTextProps } from "./types/text-replace";

export function TextReplaceMarkedText({ text,ranges,kind }: TextReplaceMarkedTextProps) {
  if (!text) return <p className="text-replace-text" data-empty="true">Leer</p>;
  return <p className="text-replace-text">{markSegments(text,ranges,kind).map(segment=>{
    const key=`${segment.kind ?? "text"}:${segment.start}`; const shown=displayLineBreaks(segment.text);
    if (segment.kind==="removed") return <del key={key}>{shown}</del>;
    if (segment.kind!=="inserted") return <span key={key}>{shown}</span>;
    return shown ? <ins key={key}>{shown}</ins> : <ins key={key} data-empty="true"><span className="sr-only">gelöscht</span></ins>;
  })}</p>;
}
