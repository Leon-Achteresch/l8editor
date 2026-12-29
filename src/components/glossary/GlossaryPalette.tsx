import { CommandPalette } from "@/components/motion/command-palette";
import { GlossaryDetail } from "./GlossaryDetail";
import { useGlossaryPalette } from "./hooks/use-glossary-palette";
import { GLOSSARY, GLOSSARY_IDS, isGlossaryId } from "./lib/glossary";
import type { GlossaryPaletteProps } from "./types/glossary";

const noAction = () => undefined;
const ITEMS = GLOSSARY_IDS.map((id) => {
  const { term, english, group, keywords } = GLOSSARY[id];
  return { id, label: term, group, keywords: [english, ...keywords], onSelect: noAction };
});

export function GlossaryPalette({ startOpen = false }: GlossaryPaletteProps) {
  const { open, setOpen, query, setQuery, show } = useGlossaryPalette(startOpen);
  return <CommandPalette className="glossary-palette" shortcut="" label="Begriffe erklären" placeholder="Begriff suchen …"
    emptyMessage="Diesen Begriff gibt es hier noch nicht." open={open} onOpenChange={setOpen} query={query} onQueryChange={setQuery}
    closeOnSelect={false} items={ITEMS}
    detail={(item, showItem) => isGlossaryId(item?.id) ? <GlossaryDetail id={item.id} onOpen={(id) => { show(id); showItem(id); }} /> : null} />;
}
