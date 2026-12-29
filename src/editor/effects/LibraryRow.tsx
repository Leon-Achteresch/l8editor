import { memo } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/interaction/IconButton";
import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { libraryIcon } from "./lib/library-icon";
import type { LibraryRowProps } from "./types/effect-library";

export const LibraryRow = memo(function LibraryRow({ entry, position, total, selected, favorite, onSelect, onApply, onFavorite, onDragStart }: LibraryRowProps) {
  const Icon = libraryIcon(entry);
  const favoriteAction = favorite ? `${entry.name} aus Favoriten entfernen` : `${entry.name} merken`;
  return <li className="effect-library-row" data-entry={entry.key} data-selected={selected} aria-posinset={position} aria-setsize={total}>
    <Button variant={selected ? "secondary" : "ghost"} className="effect-library-entry" {...guideAnchor("effects.entry", entry.original)} aria-label={entry.name} aria-pressed={selected}
      onPointerDown={(event) => onDragStart(entry, event)} onClick={() => onSelect(entry.key)} onDoubleClick={() => onApply(entry)}>
      <span className="effect-library-icon"><Icon size={15} aria-hidden="true" /></span>
      <span className="effect-library-entry-copy"><strong>{entry.name}</strong><small>{entry.category}</small></span>
    </Button>
    <IconButton icon={<Star size={12} fill={favorite ? "currentColor" : "none"} />} title={favoriteAction} tooltip={favoriteAction}
      size="icon-xs" className="effect-library-favorite" aria-pressed={favorite} onClick={() => onFavorite(entry.key)} />
  </li>;
});
