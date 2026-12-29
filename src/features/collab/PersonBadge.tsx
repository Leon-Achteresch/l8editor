import type { PersonBadgeProps } from "./types/view";

export function PersonBadge({ person }: PersonBadgeProps) {
  return <span className="person-badge" data-peer={person.color} data-away={!person.connected} aria-hidden="true">{[...person.name][0]?.toUpperCase()}</span>;
}
