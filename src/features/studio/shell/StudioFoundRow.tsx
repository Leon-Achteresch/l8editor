import { MessageSquareText } from "lucide-react";
import { foldCommandText } from "@/lib/fold-command-text";
import { excerptParts } from "./lib/excerpt-parts";
import { shortAge } from "./lib/relative-time";
import type { StudioFoundRowProps } from "./types/studio-sidebar";

export function StudioFoundRow({ id, row, query, now, cursor, onFocusRow, onOpen }: StudioFoundRowProps) {
  const { thread, excerpt } = row;
  const words = foldCommandText(query.trim());
  return <div id={id} role="treeitem" aria-level={1} aria-selected={false} aria-label={`${thread.title}: ${excerpt}`} className="studio-tree-row studio-found-row" data-cursor={cursor || undefined} onClick={() => { onFocusRow(); onOpen(); }}>
    <MessageSquareText className="studio-tree-icon" aria-hidden="true" />
    <span className="studio-found-text">
      <span><strong>{thread.title}</strong><small>{shortAge(thread.updatedAt, now)}</small></span>
      <span>{excerptParts(excerpt, words).map((part, index) => part.hit ? <mark key={index}>{part.text}</mark> : part.text)}</span>
    </span>
  </div>;
}
