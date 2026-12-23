import { memo } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/interaction/IconButton";
import { guideAnchor } from "@/features/guide/lib/guide-anchors";
import { PresetPreview } from "./PresetPreview";
import type { LibraryCardProps } from "./types/effect-library";

export const LibraryCard = memo(function LibraryCard({ entry, position, total, selected, favorite, misfit, onSelect, onApply, onFavorite, onDragStart }: LibraryCardProps) {
  const favoriteAction = favorite ? `${entry.name} aus Favoriten entfernen` : `${entry.name} merken`;
  return <li className="effect-library-card" data-entry={entry.key} data-selected={selected} data-misfit={Boolean(misfit)} aria-posinset={position} aria-setsize={total}>
    <Button variant="ghost" className="effect-library-entry" {...guideAnchor("motion.card", entry.id)} aria-disabled={Boolean(misfit)} aria-label={entry.name} aria-pressed={selected} aria-description={misfit ?? entry.description}
      onPointerDown={(event) => onDragStart(entry, event)}
      onClick={() => { onSelect(entry.key); onApply(entry); }}>
      {entry.motion && <PresetPreview preset={entry.motion} />}
      <span className="effect-library-card-name">{entry.name}</span>
    </Button>
    <IconButton icon={<Star size={12} fill={favorite ? "currentColor" : "none"} />} title={favoriteAction} tooltip={favoriteAction}
      size="icon-xs" className="effect-library-favorite" aria-pressed={favorite} onClick={() => onFavorite(entry.key)} />
  </li>;
});
