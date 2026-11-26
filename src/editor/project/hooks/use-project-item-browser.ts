import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { expandProjectItem, indexProjectItems, projectItemRows } from "../lib/project-items";
import type { ProjectItem } from "../types/project-workspace";

export function useProjectItemBrowser(items: readonly ProjectItem[] | undefined) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set());
  const focusAfterReveal = useRef(false);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const index = useMemo(() => indexProjectItems(items ?? []), [items]);
  const rows = useMemo(() => projectItemRows(index, expanded, search), [index, expanded, search]);
  const selectedRow = useMemo(() => rows.find(({ item }) => item.id === selected)
    ?? rows.find(({ item }) => item.type !== "Folder") ?? rows[0], [rows, selected]);

  useLayoutEffect(() => {
    if (focusAfterReveal.current) {
      focusAfterReveal.current = false;
      selectedButton.current?.focus();
    }
  }, [rows]);

  function select(item: ProjectItem) {
    setSelected(item.id);
    if (item.type !== "Folder" || search.trim()) return;
    setExpanded(current => {
      const next = new Set(current);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  function reveal() {
    if (selectedRow?.folderPath == null) return;
    const { item } = selectedRow;
    focusAfterReveal.current = true;
    setSelected(item.id);
    setExpanded(current => expandProjectItem(index, current, item));
    setSearch("");
  }

  return { index, search, setSearch, rows, selectedRow, selectedButton, select, setSelected, expanded, reveal };
}
