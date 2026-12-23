import { useCallback, useEffect, useState } from "react";
import { OPEN_OVERLAY } from "@/components/motion/lib/palette-shortcut";
import { currentTermElement, explainInPlace, termAtFocus } from "../lib/current-term";
import { GLOSSARY, isGlossaryId } from "../lib/glossary";
import { OPEN_GLOSSARY_EVENT } from "../lib/open-glossary-event";

export function useGlossaryPalette(startOpen: boolean) {
  const [open, setOpen] = useState(startOpen);
  const [query, setQuery] = useState("");
  const show = useCallback((id: unknown) => {
    setQuery(isGlossaryId(id) ? GLOSSARY[id].term : "");
    setOpen(true);
  }, []);

  useEffect(() => {
    const onOpen = (event: Event) => show(event instanceof CustomEvent ? event.detail : undefined);
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "F1" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (event.repeat) return;
      if (open) { setOpen(false); return; }
      if (!document.querySelector(OPEN_OVERLAY)) { show(currentTermElement()?.dataset.term); return; }
      const term = termAtFocus();
      if (term?.matches(".glossary-term")) explainInPlace(term);
    };
    window.addEventListener(OPEN_GLOSSARY_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_GLOSSARY_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, show]);

  return { open, setOpen, query, setQuery, show };
}
