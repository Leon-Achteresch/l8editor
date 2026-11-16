import { AnimatedButton } from "@/components/interaction/AnimatedButton";
import { useCommandPalette } from "./hooks/use-command-palette";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
// beui.dev/components/blocks/command-palette

import { EASE_OUT } from "@/lib/ease";

import { PresenceGate } from "@/components/interaction/PresenceGate";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { createPortal } from "react-dom";

import { CommandPaletteFooter } from "./command-palette/CommandPaletteFooter";
import { CommandPaletteOption } from "./command-palette/CommandPaletteOption";
import { CommandPaletteScopes } from "./command-palette/CommandPaletteScopes";
import type { CommandPaletteProps } from "./types/command-palette";
import "./command-palette.css";

// Opened via a keyboard shortcut many times a day — entrance must read as
// instant. Tight spring, even faster exit.

const PANEL_SPRING = {
  type: "spring",
  stiffness: 560,
  damping: 40,
  mass: 0.5,
} as const;

export function CommandPalette({
  items,
  label = "Befehlspalette",
  categories,
  className,
  backdropClassName,
  shortcut = "k",
  placeholder = "Befehl suchen …",
  emptyMessage = "Keine Treffer.",
  open: controlledOpen,
  onOpenChange,
  query: controlledQuery, onQueryChange, filterItems, closeOnSelect = true, status,
}: CommandPaletteProps) {
  const {
    mounted,
    open,
    setOpen,
    query,
    setQuery,
    category,
    setCategory,
    counts,
    total,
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
    onKeyDown,
  } = useCommandPalette({ items, categories, shortcut, open: controlledOpen, onOpenChange, query: controlledQuery, onQueryChange, filterItems, closeOnSelect });

  // Portaled to <body> so ancestors with transforms, filters, or fixed
  // positioning can't trap the overlay in their stacking context, and mounted
  // only while open. The chrome is two fixed siblings rather than one wrapper:
  // the backdrop spans the viewport edges but carries the scrim colour, and the
  // layer positioning the panel is inset off every edge. Both hang off
  // `PresenceGate`, so interaction releases in the same commit that starts the
  // exit rather than when it ends — `open` is already false for those frames.
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence initial={false}>
      {open ? (
        <PresenceGate key="backdrop">
          {({ gate }) => (
            <AnimatedButton
              variant="ghost"
              type="button"
              aria-label={`Schließen: ${label}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: { duration: 0.12, ease: EASE_OUT },
              }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              {...gate}
              onClick={() => setOpen(false)}
              className={cn("command-palette-backdrop", backdropClassName)}
            />
          )}
        </PresenceGate>
      ) : null}

      {open ? (
        <PresenceGate key="panel-layer">
          {({ isPresent, gate }) => (
            // The layer itself never takes pointer events, so it carries
            // `inert` alone rather than the gate's pointer-events value.
            <div inert={!isPresent} className="command-palette-layer">
              <motion.div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={label}
                initial={{
                  opacity: 0,
                  y: reduce ? 0 : -8,
                  scale: reduce ? 1 : 0.97,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: reduce ? 0 : -8,
                  scale: reduce ? 1 : 0.97,
                  transition: { duration: 0.12, ease: EASE_OUT },
                }}
                transition={reduce ? { duration: 0.1 } : PANEL_SPRING}
                {...gate}
                onKeyDown={onKeyDown}
                className={cn("command-palette", className)}
              >
                <div className="command-palette-search">
                  <Search size={17} strokeWidth={1.75} aria-hidden="true" />
                  <Input
                    ref={inputRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={category ? `In ${category} suchen …` : placeholder}
                    role="combobox"
                    // The field only exists while the palette is open.
                    aria-expanded="true"
                    aria-controls={`${uid}-list`}
                    aria-activedescendant={rows.length > 0 ? `${uid}-opt-${active}` : undefined}
                    aria-autocomplete="list"
                    spellCheck={false}
                    autoComplete="off"
                    className="command-palette-input"
                    data-touch={canTouch || undefined}
                  />
                  <kbd aria-hidden="true">Esc</kbd>
                </div>
                {status && <p className="command-palette-status" role="status">{status}</p>}
                {categories && (
                  <CommandPaletteScopes scopes={categories} active={category} total={total} counts={counts} onSelect={(scope) => {
                    setCategory(scope);
                    inputRef.current?.focus();
                  }} />
                )}
                <div
                  ref={listRef}
                  id={`${uid}-list`}
                  role="listbox"
                  aria-label={label}
                  className="command-palette-list"
                >
                  {rows.length === 0 ? (
                    <div className="command-palette-empty" aria-live="polite">
                      <p>{emptyMessage}</p>
                      {category && counts.size > 0 && (
                        <Button variant="secondary" size="sm" onClick={() => {
                          setCategory("");
                          inputRef.current?.focus();
                        }}>In allen Bereichen suchen</Button>
                      )}
                    </div>
                  ) : (
                    grouped.map(([group, list]) => (
                      <div key={group} role="group" aria-label={group} className="command-palette-group">
                        <div aria-hidden className="command-palette-group-label">{group}</div>
                        {list.map((it) => {
                          // `rows` holds these very objects, in render order.
                          const idx = rows.indexOf(it);
                          return (
                            <CommandPaletteOption
                              key={it.id}
                              item={it}
                              index={idx}
                              uid={uid}
                              query={query}
                              active={idx === active}
                              reduce={reduce}
                              hasIcons={hasIcons}
                              onHover={() => moveTo(it.id)}
                              onSelect={() => {
                                if (it.disabled) return;
                                it.onSelect();
                                if (closeOnSelect) setOpen(false);
                              }}
                            />
                          );
                        })}
                      </div>
                    ))
                  )}
                </div>
                <CommandPaletteFooter count={rows.length} scoped={Boolean(categories?.length)} />
              </motion.div>
            </div>
          )}
        </PresenceGate>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
