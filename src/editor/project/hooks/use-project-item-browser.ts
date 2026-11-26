import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { expandProjectItem, indexProjectItems, projectItemRows } from "../lib/project-items";
import type { ProjectFolderKey, ProjectItem } from "../types/project-workspace";

export function useProjectItemBrowser(items: readonly ProjectItem[] | undefined) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set());
  const focusAfterSelection = useRef(false);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const index = useMemo(() => indexProjectItems(items ?? []), [items]);
  const rows = useMemo(() => projectItemRows(index, expanded, search), [index, expanded, search]);
  const selectedIndex = useMemo(() => {
    const index = selected === null ? -1 : rows.findIndex(({ item }) => item.id === selected);
    if (index >= 0 || !rows.length) return index;
    return Math.max(0, rows.findIndex(({ item }) => item.type !== "Folder"));
  }, [rows, selected]);
  const selectedRow = rows[selectedIndex];

  useLayoutEffect(() => {
    if (focusAfterSelection.current && selectedButton.current) {
      focusAfterSelection.current = false;
      selectedButton.current.focus();
    }
  });

  function requestRowFocus() {
    focusAfterSelection.current = true;
  }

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
    requestRowFocus();
    setSelected(item.id);
    setExpanded(current => expandProjectItem(index, current, item));
    setSearch("");
  }

  function navigateFolder(item: ProjectItem, key: ProjectFolderKey) {
    const forward = key === "ArrowRight";
    if (forward && item.type !== "Folder") return;
    if (item.type === "Folder" && expanded.has(item.id) !== forward) {
      select(item);
      return;
    }
    const destination = forward ? index.children.get(item.id)?.[0]?.id : item.parent;
    if (destination == null) return;
    if (destination === selectedRow?.item.id && selectedButton.current) {
      selectedButton.current.focus();
      return;
    }
    requestRowFocus();
    setSelected(destination);
  }

  return { index, search, setSearch, rows, selectedIndex, selectedRow, selectedButton, select, setSelected, expanded, reveal, requestRowFocus, navigateFolder };
}
