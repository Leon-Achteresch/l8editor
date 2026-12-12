import type { TimelineInterchangeListProps } from "./types/timeline-interchange";

export function TimelineInterchangeList({ title, items }: TimelineInterchangeListProps) {
  if (items.length === 0) return null;
  return (
    <section className="interchange-list" aria-label={title}>
      <h3>{title} ({items.length})</h3>
      <ul>
        {items.map(item => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}
