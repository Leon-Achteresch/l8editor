import type { TextMatch, TextRange, TextReplaceTask, TextSearchTarget, TextSegment, MarkKind } from "../types/text-replace";

export const CONTEXT_CHARS = 28;
const LINE_BREAK = /\r\n|\r|\n/gu;


export function plural(count: number, one: string, many: string) {
  return `${count} ${count===1 ? one : many}`;
}

export function charRange({ start,end }: TextRange) {
  return end-start===1 ? `${start+1}` : `${start+1}–${end}`;
}

export function targetName(target: Pick<TextSearchTarget,"comp"|"compName"|"layer"|"layerName">) {
  return `${target.compName} #${target.comp} / ${target.layerName} #${target.layer}`;
}

export function sameTarget(a: Pick<TextMatch,"comp"|"layer"|"prop">, b: Pick<TextMatch,"comp"|"layer"|"prop">) {
  return a.comp===b.comp && a.layer===b.layer && a.prop===b.prop;
}

export function groupByComp<T extends { comp: number }>(comps: { id: number; name: string }[], items: T[]) {
  return comps.map(comp => ({ comp, items: items.filter(item => item.comp===comp.id) })).filter(group => group.items.length>0);
}

export function markSegments(text: string, ranges: TextRange[], kind: MarkKind): TextSegment[] {
  const chars=Array.from(text); const segments: TextSegment[]=[]; let cursor=0;
  for (const range of [...ranges].sort((a,b) => a.start-b.start)) {
    if (range.start>cursor) segments.push({ start: cursor, text: chars.slice(cursor,range.start).join(""), kind: null });
    segments.push({ start: range.start, text: chars.slice(range.start,range.end).join(""), kind });
    cursor=Math.max(cursor,range.end);
  }
  if (cursor<chars.length) segments.push({ start: cursor, text: chars.slice(cursor).join(""), kind: null });
  return segments;
}

export function displayLineBreaks(text: string) {
  return text.replace(/\r\n?/gu,"\n");
}

export function insertedRanges(matches: TextRange[], replacement: string): TextRange[] {
  const length=Array.from(replacement).length; let shift=0;
  return [...matches].sort((a,b) => a.start-b.start).map(match => {
    const start=match.start+shift; shift+=length-(match.end-match.start);
    return { start, end: start+length };
  });
}

export function hitSnippet(text: string, { start,end }: TextRange, radius = CONTEXT_CHARS) {
  const chars=Array.from(text); const from=Math.max(0,start-radius); const to=Math.min(chars.length,end+radius);
  const show=(part: string[]) => part.join("").replace(LINE_BREAK,"↵");
  return { before: show(chars.slice(from,start)), hit: show(chars.slice(start,end)), after: show(chars.slice(end,to)), clippedStart: from>0, clippedEnd: to<chars.length };
}

export function styleLabel(style: { font: string; style: string } | null) {
  return style ? `${style.font} ${style.style}` : "Stilgrenze";
}

const TASK_STATUS: Record<TextReplaceTask,string> = {
  search: "Text wird gesucht …",
  preview: "Plan wird erstellt …",
  apply: "Ersetzungen werden angewendet …",
};

export function flowStatus({ task,compCount,searchTotal,selectedCount,planChanges }: { task: TextReplaceTask|null; compCount: number; searchTotal: number|null; selectedCount: number; planChanges: number|null }) {
  if (task) return TASK_STATUS[task];
  if (planChanges===0) return "Keine Änderung.";
  if (searchTotal!==null) return `${selectedCount} von ${searchTotal} Treffern gewählt`;
  return compCount ? "Noch keine Suche" : "Keine Komposition gewählt";
}

export function replacementStatus(replacement: string|null, valid: boolean, maxChars: number) {
  if (replacement===null) return { tone: "muted", text: "Noch kein Ersatz gesetzt." } as const;
  if (replacement==="") return { tone: "warning", text: "Gewählte Treffer werden gelöscht." } as const;
  if (!valid) return { tone: "danger", text: `Höchstens ${maxChars} Zeichen ohne Zeilenumbruch.` } as const;
  return { tone: "muted", text: `${Array.from(replacement).length}/${maxChars} Zeichen, wörtlich` } as const;
}
