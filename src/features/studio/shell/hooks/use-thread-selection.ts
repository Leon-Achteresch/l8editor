import { useState } from "react";
import type { SidebarRow, ThreadSelection } from "../types/studio-sidebar";

const NONE: ReadonlySet<string> = new Set();

export function useThreadSelection(rows: SidebarRow[], active: string | null): ThreadSelection {
  const [kept, setKept] = useState(NONE);
  const [anchor, setAnchor] = useState<string | null>(null);
  const listed = rows.flatMap((row) => row.kind === "thread" ? [row.id] : []);
  const chosen = kept.size ? new Set(listed.filter((id) => kept.has(id))) : NONE;
  const start = active !== null && listed.includes(active) ? active : null;

  return {
    chosen,
    toggle: (id) => {
      const next = new Set(chosen.size || start === null || start === id ? chosen : [start]);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setKept(next);
      setAnchor(id);
    },
    extendTo: (id) => {
      const from = listed.indexOf(anchor !== null && chosen.size ? anchor : start ?? id);
      const to = listed.indexOf(id);
      if (to < 0) return;
      setKept(new Set(listed.slice(Math.min(Math.max(from, 0), to), Math.max(from, to) + 1)));
      if (!chosen.size) setAnchor(start ?? id);
    },
    chooseAll: () => setKept(new Set(listed)),
    clear: () => { setKept(NONE); setAnchor(null); },
  };
}
