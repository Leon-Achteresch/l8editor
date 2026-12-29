import type { PeerPointerProps } from "./types/view";

export function PeerPointer({ person, register }: PeerPointerProps) {
  return <div className="peer-pointer" data-peer={person.color} ref={(element) => { register(person.id, element); return () => register(person.id, null); }}>
    <svg viewBox="0 0 16 16" width="16" height="16"><path d="M2 1.5 13.5 7 8 8.6 5.6 14z" /></svg>
    <span>{person.name}</span>
  </div>;
}
