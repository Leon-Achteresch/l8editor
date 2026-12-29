import { Fragment } from "react";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import { LibraryCard } from "./LibraryCard";
import { LibraryRow } from "./LibraryRow";
import { layerMisfit } from "./lib/layer-fit";
import type { LibraryResultsProps } from "./types/effect-library";

export function LibraryResults({ entries, grouped, selection, favorites, layers, resultsId, list, onKeyDown, ...actions }: LibraryResultsProps) {
  const cards = Boolean(entries[0]?.motion);
  return <SharedTooltipProvider><ul ref={list} id={resultsId} data-layout={cards ? "cards" : "rows"} aria-label="Ergebnisse" onKeyDown={onKeyDown}>
    {entries.map((entry, index) => {
      const item = { entry, position: index + 1, total: entries.length, selected: selection?.key === entry.key, favorite: favorites.includes(entry.key), ...actions };
      return <Fragment key={entry.key}>
        {grouped && entries[index - 1]?.category !== entry.category && <li role="presentation" className="effect-library-group studio-meta">{entry.category}</li>}
        {cards ? <LibraryCard {...item} misfit={layerMisfit(entry, layers)} /> : <LibraryRow {...item} />}
      </Fragment>;
    })}
  </ul></SharedTooltipProvider>;
}
