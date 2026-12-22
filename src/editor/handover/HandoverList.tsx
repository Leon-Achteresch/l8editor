import type { HandoverListProps } from "./types/handover";

export function HandoverList({ title, entries }: HandoverListProps) {
  if (entries.length === 0) return null;
  return <section className="handover-list">
    <h3>{title}</h3>
    <ul tabIndex={0} aria-label={title}>{entries.map((entry) => <li key={entry}>{entry}</li>)}</ul>
  </section>;
}
