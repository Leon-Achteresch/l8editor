import { createCommandSearch } from "@/lib/command-search";

import { useOnOpen } from "@/hooks/use-on-open";
import { useRowCursor } from "@/hooks/use-row-cursor";
import { useTouchCapable } from "@/hooks/use-touch-capable";

import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { usePaletteFocus } from "./use-palette-focus";
import { matchesPaletteShortcut, OPEN_OVERLAY } from "../lib/palette-shortcut";
import type { CommandItem, CommandPaletteProps } from "../types/command-palette";

const UNGROUPED = "Befehle";
const EMPTY_ITEMS: CommandItem[] = [];

export function useCommandPalette({
  items: suppliedItems,
  categories,
  shortcut = "k",
  open: controlledOpen,
  onOpenChange,
  query: controlledQuery, onQueryChange, filterItems = true, closeOnSelect = true,
}: Pick<CommandPaletteProps, "items" | "categories" | "shortcut" | "open" | "onOpenChange" | "query" | "onQueryChange" | "filterItems" | "closeOnSelect">) {
  const [internalOpen, setInternalOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : internalOpen;
  const items = open ? suppliedItems : EMPTY_ITEMS;
  const setOpen = useCallback(
    (v: boolean) => {
      if (!controlled) setInternalOpen(v);
      onOpenChange?.(v);
    },
    [controlled, onOpenChange],
  );
  const selectItem = useCallback((item: CommandItem) => {
    if (item.disabled) return;
    item.onSelect();
    if (closeOnSelect) setOpen(false);
  }, [closeOnSelect, setOpen]);

  const [internalQuery, setInternalQuery] = useState("");
  const query = controlledQuery ?? internalQuery;
  const setQuery = (next: string) => { if (controlledQuery === undefined) setInternalQuery(next); onQueryChange?.(next); };
  const [category, setCategory] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  usePaletteFocus(open, panelRef);
  // Portal target only exists client-side; render nothing during SSR/hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const uid = useId();
  const reduce = useReducedMotion();
  const canTouch = useTouchCapable();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing) return;
      if (matchesPaletteShortcut(e, shortcut)) {
        if (!open && document.querySelector(OPEN_OVERLAY)) return;
        e.preventDefault();
        setOpen(!open);
        return;
      }
      if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, shortcut, setOpen]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    root.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      root.style.overflow = previousRootOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [open]);

  const needsIndex = open && filterItems && query.trim().length > 0;
  const search = useMemo(() => needsIndex ? createCommandSearch(items) : null, [items, needsIndex]);
  const matches = useMemo(() => search ? search(query) : items, [items, query, search]);
  const filtered = useMemo(
    () => (category ? matches.filter((item) => item.group === category) : matches),
    [matches, category],
  );
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const item of matches) if (item.group) result.set(item.group, (result.get(item.group) ?? 0) + 1);
    return result;
  }, [matches]);

  // Reserve the icon column only when at least one item brings an icon, so
  // icon-less lists don't render a dead gap before every label.
  const hasIcons = useMemo(() => items.some((it) => it.icon), [items]);

  const grouped = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    filtered.forEach((it) => {
      const g = it.group ?? UNGROUPED;
      const groupItems = map.get(g) ?? [];
      groupItems.push(it);
      map.set(g, groupItems);
    });
    let offset = 0;
    return Array.from(map, ([name, items]) => {
      const start = offset;
      offset += items.length;
      return { name, items, start };
    });
  }, [filtered]);

  // Grouping reorders the list, so the rendered order is not the filtered
  // order whenever two groups interleave. Everything that has to agree on
  // "which row" — the highlight, the ids, Enter, the scroll — reads this one
  // array, so they cannot drift apart.
  const rows = useMemo(() => grouped.flatMap(group => group.items), [grouped]);
  const canSearchAll = Boolean(category) && rows.length === 0 && matches.length > 0;

  const { activeIndex: active, moveTo, moveActive } = useRowCursor(rows, `${category}\u0000${query}`);

  const pickItem = useCallback((item: CommandItem) => {
    moveTo(item.id);
    selectItem(item);
  }, [moveTo, selectItem]);

  const showItem = useCallback((id: string) => {
    moveTo(id);
    inputRef.current?.focus();
  }, [moveTo]);

  // Clearing the query would drop the cursor on its own, but only if it had
  // changed; `moveTo(null)` covers reopening on an already-empty query.
  useOnOpen(open, () => {
    setInternalQuery("");
    setCategory("");
    moveTo(null);
  });

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      if (panelRef.current?.contains(document.activeElement)) return;
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const cycleCategory = (step: number) => {
    const scopes = ["", ...(categories ?? [])];
    const next = (scopes.indexOf(category) + step + scopes.length) % scopes.length;
    setCategory(scopes[next]);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const fromInput = e.target === inputRef.current;
    const fromOption = e.target instanceof HTMLElement && Boolean(e.target.closest('[role="option"]'));
    if (!fromInput && !fromOption) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (fromOption) inputRef.current?.focus();
      moveActive(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter" && fromInput) {
      e.preventDefault();
      const it = rows[active];
      if (it) pickItem(it);
    } else if (e.key === "Tab" && fromInput && categories?.length && !canSearchAll) {
      e.preventDefault();
      cycleCategory(e.shiftKey ? -1 : 1);
    } else if (e.key === "Backspace" && fromInput && !query && category) {
      e.preventDefault();
      setCategory("");
    }
  };

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLButtonElement>(`[data-index="${active}"]`);
    el?.scrollIntoView?.({ block: "nearest" });
  }, [active, open]);

  return {
    mounted,
    open,
    setOpen,
    query,
    setQuery,
    category,
    setCategory,
    counts,
    canSearchAll,
    total: matches.length,
    panelRef,
    uid,
    reduce,
    canTouch,
    inputRef,
    listRef,
    hasIcons,
    grouped,
    rows,
    active,
    moveTo,
    pickItem,
    showItem,
    onKeyDown,
  };
}
