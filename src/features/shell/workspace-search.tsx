import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionButton } from "@/components/interaction/MotionButton";
import { MotionInput } from "@/components/interaction/MotionInput";
import { useEffect, useRef, useState } from "react";
import type { WorkspaceSearchProps } from "./types/workspace-search";
import { focusWorkspaceSection, WORKSPACE_SECTIONS } from "./lib/workspace-navigation";

export function WorkspaceSearch({ onClose }: WorkspaceSearchProps) {
  const { reveal } = useMotionFeedback();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const matches = WORKSPACE_SECTIONS.filter((section) => section.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  useEffect(() => { ref.current?.showModal(); }, []);
  return <m.dialog {...reveal} ref={ref} className="workspace-search" aria-label="Arbeitsbereich durchsuchen" onCancel={onClose}>
    <div className="workspace-search-close"><MotionButton type="button" aria-label="Suche schließen" onClick={onClose}>Schließen</MotionButton></div>
    <MotionInput autoFocus aria-label="Arbeitsbereich durchsuchen" placeholder="Projekt, Komposition, Timeline …" value={query} onChange={(event) => setQuery(event.target.value)} />
    <nav aria-label="Suchergebnisse">{matches.map((section) => <MotionButton key={section.selector} onClick={() => {
      ref.current?.close();
      onClose();
      focusWorkspaceSection(section.selector);
    }}>{section.label}</MotionButton>)}</nav>
    {!matches.length && <p role="status">Keine passenden Bereiche gefunden.</p>}
  </m.dialog>;
}
